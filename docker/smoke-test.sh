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
export RELEASE_SHA="${RELEASE_SHA:-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa}"
export RENDER_GIT_COMMIT="$RELEASE_SHA"

docker run --rm --network host --env DB_URL catalog-production php artisan migrate --force
docker run --rm --network host --env DB_URL catalog-production \
  php artisan db:seed --force --class=DemoProductSeeder
docker run --rm --network host --env DB_URL catalog-production \
  php artisan db:seed --force --class=DemoCatalogSeeder
container=$(docker run --detach --network host --env DB_URL --env PORT --env APP_KEY \
  --env APP_URL --env RENDER_GIT_COMMIT catalog-production)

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

https_get /up >/dev/null
test "$(https_get /art/neon-divide.webp | wc -c)" -gt 1000
NODE_EXTRA_CA_CERTS="$workdir/cert.pem" PUBLIC_APP_ORIGIN="$APP_URL" RELEASE_TIMEOUT_MS=20000 \
  node scripts/release.mjs verify
PLAYWRIGHT_BASE_URL="$APP_URL" PLAYWRIGHT_LOCAL_TLS=true npm run test:browser
node tests/checkout-concurrency.mjs
