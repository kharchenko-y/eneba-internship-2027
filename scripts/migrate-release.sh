#!/usr/bin/env bash
set -euo pipefail

: "${DB_URL:?Missing Neon migration credential}"
restock_batch=${RESTOCK_BATCH:-}
if [[ -n "$restock_batch" && ! "$restock_batch" =~ ^[a-z0-9][a-z0-9-]{0,39}$ ]]; then
  echo 'Invalid demo stock batch name.' >&2
  exit 1
fi

umask 077
log=$(mktemp)
trap 'rm -f -- "$log"' EXIT

run_artisan() {
  local stage=$1
  shift
  if ! docker run --rm --env DB_URL catalog-release php artisan "$@" --no-ansi >"$log" 2>&1; then
    echo "$stage failed." >&2
    grep -oE 'SQLSTATE\[[0-9A-Z]{5}\]' "$log" | sort -u >&2 || true
    sed -nE 's/^[[:space:]]*([0-9]{4}_[0-9]{2}_[0-9]{2}_[0-9]{6}_[a-z0-9_]+)[ .]+(FAIL).*$/\1 \2/p' "$log" >&2
    exit 1
  fi
}

run_artisan 'Production migration' migrate --force
sed -nE 's/^[[:space:]]*([0-9]{4}_[0-9]{2}_[0-9]{2}_[0-9]{6}_[a-z0-9_]+)[ .]+[[:digit:].]+(ms|s) (DONE).*$/\1 \3/p' "$log"
run_artisan 'Migration status' migrate:status
if grep -qE '^[[:space:]]*[0-9]{4}_[0-9]{2}_[0-9]{2}_[0-9]{6}_.*Pending' "$log"; then
  echo 'Production still has pending migrations.' >&2
  exit 1
fi

if [[ "${SEED_DEMO:-false}" == true ]]; then
  run_artisan 'Optional storefront seed' db:seed --force --class=DemoCatalogSeeder
  echo 'Insert-only storefront seed completed.'
fi
if [[ -n "$restock_batch" ]]; then
  run_artisan 'Optional demo restock' demo:restock "$restock_batch"
  inserted=$(sed -nE 's/^Demo stock batch [a-z0-9-]+ added ([0-9]+) keys\.[[:space:]]*$/\1/p' "$log")
  if [[ ! "$inserted" =~ ^[0-9]+$ ]]; then
    echo 'The restock command did not report an inserted count.' >&2
    exit 1
  fi
  printf 'Demo stock batch %s added %s keys.\n' "$restock_batch" "$inserted"
fi
echo 'Production migrations completed.'
