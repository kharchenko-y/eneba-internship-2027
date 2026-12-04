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
test "$(https_get /art/orbit-wreckers.webp | wc -c)" -gt 1000
test "$(https_get /favicon.ico | wc -c)" -gt 100

check_headers() {
  local path=$1 expected=$2 headers
  headers=$(curl --silent --show-error --cacert "$workdir/cert.pem" -D - -o /dev/null "$APP_URL$path")
  grep -Ei "^HTTP/[0-9.]+ $expected " <<<"$headers" >/dev/null
  grep -Ei '^X-Frame-Options: DENY[[:space:]]*$' <<<"$headers" >/dev/null
  grep -Ei '^X-Content-Type-Options: nosniff[[:space:]]*$' <<<"$headers" >/dev/null
  grep -Ei '^Referrer-Policy: strict-origin-when-cross-origin[[:space:]]*$' <<<"$headers" >/dev/null
  if grep -Ei '^Set-Cookie:' <<<"$headers" >/dev/null; then
    echo "Unexpected cookie on $path" >&2
    return 1
  fi
}

check_headers / 200
check_headers /api/products 200
check_headers /art/orbit-wreckers.webp 200
check_headers /favicon.ico 200
check_headers /api/nonexistent 404

NODE_EXTRA_CA_CERTS="$workdir/cert.pem" PUBLIC_APP_ORIGIN="$APP_URL" RELEASE_TIMEOUT_MS=20000 \
  node scripts/release.mjs verify
# Exercise the production image's database-backed limiter through the local HTTPS ingress.
NODE_EXTRA_CA_CERTS="$workdir/cert.pem" node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { request } from '@playwright/test';

const origin = process.env.APP_URL;
assert.equal(origin, 'https://localhost:18443');
const client = await request.newContext({ baseURL: origin, extraHTTPHeaders: { Accept: 'application/json' } });
try {
  const session = await client.get('/api/session');
  assert.equal(session.status(), 200);
  assert.match(session.headers()['cache-control'], /\bno-store\b/);

  const home = await client.get('/');
  const assets = [...(await home.text()).matchAll(/(?:src|href)="(\/build\/assets\/[^"]+\.(?:css|js))"/g)]
    .map(([, path]) => path);
  assert.ok(assets.some(path => path.endsWith('.js')));
  assert.ok(assets.some(path => path.endsWith('.css')));
  for (const path of [...new Set([...assets, '/art/neon-divide-360-5ac5c3f5b503.webp'])]) {
    const asset = await client.get(path);
    assert.equal(asset.status(), 200, path);
    assert.equal(asset.headers()['cache-control'], 'public, max-age=31536000, immutable', path);
  }
  for (const [path, status] of [['/art/neon-divide.webp', 200], ['/art/missing-360-aaaaaaaaaaaa.webp', 404]]) {
    const asset = await client.get(path);
    assert.equal(asset.status(), status, path);
    assert.doesNotMatch(asset.headers()['cache-control'] ?? '', /\bimmutable\b/, path);
  }
  console.log('Fingerprinted styles, scripts and art cache immutably; private and missing responses retain their policies.');

  const { csrf_token } = await session.json();
  const identity = `limiter-${randomUUID()}@example.com`;
  const login = (email, source) => client.post('/api/login', {
    headers: { 'X-CSRF-TOKEN': csrf_token, 'X-Forwarded-For': source },
    data: { email, password: 'synthetic-invalid-password' },
  });
  for (let attempt = 0; attempt < 5; attempt++) {
    const email = attempt % 2 ? ` ${identity.toUpperCase()} ` : identity;
    const reply = await login(email, `192.0.2.${20 + attempt}`);
    assert.equal(reply.status(), 422);
    assert.equal(Number(reply.headers()['x-ratelimit-remaining']), 4 - attempt);
  }
  const limited = await login(identity, '192.0.2.25');
  assert.equal(limited.status(), 429);
  assert.ok(Number(limited.headers()['retry-after']) > 0);
  assert.equal((await login(`control-${randomUUID()}@example.com`, '192.0.2.25')).status(), 422);
  console.log('Database-backed login limit passed through local HTTPS across six client contexts.');
} finally {
  await client.dispose();
}
JS

PLAYWRIGHT_BASE_URL="$APP_URL" PLAYWRIGHT_LOCAL_TLS=true npm run test:browser
node tests/checkout-concurrency.mjs

for job in first second; do
  docker run --rm --network host --env DB_URL catalog-production \
    php artisan demo:restock ci-concurrent >"$workdir/restock-$job.log" &
  if [[ "$job" == first ]]; then first_pid=$!; else second_pid=$!; fi
done
wait "$first_pid"
wait "$second_pid"
test "$(sort "$workdir"/restock-*.log)" = $'Demo stock batch ci-concurrent added 0 keys.\nDemo stock batch ci-concurrent added 460 keys.'
echo 'Concurrent demo restock passed: 460 new keys, one batch.'

docker tag catalog-production catalog-release
smoke_release() (
  # In CI only, the disposable PostgreSQL service is exposed on the runner's loopback interface.
  docker() {
    local subcommand=$1
    shift
    command docker "$subcommand" --network host "$@"
  }
  export -f docker
  SEED_DEMO=false RESTOCK_BATCH="$1" bash scripts/migrate-release.sh
)

if smoke_release 'invalid batch' >"$workdir/restock-invalid.log" 2>&1; then
  echo 'The release accepted an invalid batch name.' >&2
  exit 1
fi
grep -Fx 'Invalid demo stock batch name.' "$workdir/restock-invalid.log"
default_release=$(smoke_release '')
if grep -q '^Demo stock batch ' <<<"$default_release"; then
  echo 'A release with a blank batch unexpectedly restocked.' >&2
  exit 1
fi
echo 'Release with a blank batch skipped restock.'
smoke_release ci-release | grep -Fx 'Demo stock batch ci-release added 460 keys.'
smoke_release ci-release | grep -Fx 'Demo stock batch ci-release added 0 keys.'
