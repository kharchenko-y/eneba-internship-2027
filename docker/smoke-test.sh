#!/usr/bin/env bash
set -euo pipefail

: "${DB_URL:?Supply the disposable PostgreSQL URL}"

workdir=$(mktemp -d)
container=
proxy_pid=
cleanup() {
  local status=$?
  if [[ -n "$proxy_pid" ]]; then
    kill "$proxy_pid" 2>/dev/null || true
  fi
  if [[ -n "$container" ]]; then
    if (( status != 0 )); then
      docker logs "$container" >&2 || true
    fi
    docker rm --force "$container" >/dev/null || true
  fi
  rm -rf -- "$workdir"
}
trap cleanup EXIT

export PORT=18765
export APP_KEY='base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
export APP_URL='https://localhost:18443'

docker run --rm --network host --env DB_URL catalog-production php artisan migrate --force
docker run --rm --network host --env DB_URL catalog-production \
  php artisan db:seed --force --class=DemoProductSeeder
container=$(docker run --detach --network host --env DB_URL --env PORT --env APP_KEY \
  --env APP_URL catalog-production)

curl --silent --show-error --fail --retry 20 --retry-connrefused --retry-delay 1 \
  "http://127.0.0.1:$PORT/up" >/dev/null
echo "Health check passed on alternate PORT=$PORT."

openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=localhost' \
  -addext 'subjectAltName=DNS:localhost' \
  -keyout "$workdir/key.pem" -out "$workdir/cert.pem" 2>/dev/null

node --input-type=module - "$workdir" <<'JS' &
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';

const directory = process.argv[2];
createServer({
  key: readFileSync(directory + '/key.pem'),
  cert: readFileSync(directory + '/cert.pem'),
}, (incoming, outgoing) => {
  const upstream = request({
    hostname: '127.0.0.1',
    port: process.env.PORT,
    path: incoming.url,
    method: incoming.method,
    headers: { ...incoming.headers, 'x-forwarded-proto': 'https' },
  }, (reply) => {
    outgoing.writeHead(reply.statusCode, reply.headers);
    reply.pipe(outgoing);
  });
  upstream.on('error', () => {
    outgoing.writeHead(502);
    outgoing.end();
  });
  incoming.pipe(upstream);
}).listen(18443, '127.0.0.1');
JS
proxy_pid=$!

https_get() {
  curl --silent --show-error --fail --cacert "$workdir/cert.pem" \
    --retry 5 --retry-connrefused --retry-delay 1 "$APP_URL$1"
}

https_get / >"$workdir/page.html"
grep -q 'id="catalog-root"' "$workdir/page.html"
mapfile -t assets < <(grep -oE '(src|href)="/build/assets/[^"]+"' "$workdir/page.html" \
  | cut -d '"' -f 2 | sort -u)
test "${#assets[@]}" -ge 2
for asset in "${assets[@]}"; do
  test -n "$(https_get "$asset")"
  echo "HTTPS asset passed: $asset"
done

https_get /api/catalog | jq -e \
  '.products | length == 1 and (.[0] | .slug == "signal-drift" and .title == "Signal Drift" and (.id | type == "number"))'
echo 'Production container read the seeded row from PostgreSQL over HTTPS.'
