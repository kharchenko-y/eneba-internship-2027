# Night Arcade

An indie game marketplace for the Eneba internship assignment. Laravel serves the React storefront and the PostgreSQL-backed homepage, catalog and seller-offer API. All game art was originally generated for Night Arcade and is served as local WebP.

## Try the demo

Open the [public storefront](https://eneba-internship-2027-ouc5.onrender.com/) or follow the local setup below to try this revision. The first public request can take a moment while the free Render instance wakes up.

1. Browse featured games, filter by platform or open Games under €10. In this revision, typing `nein divde` suggests Neon Divide with its starting price. Suggestions search the whole catalog. You can clear catalog filters and keep your search text.
2. On the product page, compare seller prices, ratings and availability. Check regional compatibility, fictional activation guidance and game details. The selected offer is shareable from the product URL. Back to catalog restores a valid browse context. On a phone, the seller list comes before Add to cart.
3. Review the cart. Guest checkout shows the chosen seller, platform, activation region, live quote check and total. Sign in or create an account to return to the same cart and recheck availability.
4. On a local demo database, decline the simulated payment to see how checkout recovers, then approve it. Open Orders to revisit the receipt and copy the fictional key. Ember Archive demonstrates the sold-out state.

## Architecture

- **Storefront.** Laravel serves React and TypeScript from the same origin. Public REST routes for catalog, homepage, offers and quotes stay stateless. Homepage blocks load independent PostgreSQL feeds so one unavailable section leaves the others usable. Search ranks exact, prefix and substring matches ahead of bounded spelling recovery. Filters and pagination live in the URL.
- **Accounts.** Laravel uses PostgreSQL-backed cookie sessions and CSRF protection for buyer operations. Checkout requires an authenticated buyer. Order history and receipts are scoped to that buyer, and receipt responses carrying keys use `Cache-Control: no-store, private`.
- **Inventory and checkout.** A product has seller offers, and each offer has a pool of keys. Checkout claims a buyer-scoped request ID, locks the offers in a stable order and checks current price and stock inside one PostgreSQL transaction. Unique order-item constraints prevent a key from being assigned twice. A retry of the same confirmation returns the existing receipt. The order item stores the purchase-time title, seller, price and compatibility details.

## Scope decisions

The focus is the full buyer journey. Seeded sellers and fictional games make seller comparison, regional compatibility and low stock testable without running a seller portal. The demo uses EUR and one key per selected offer per order. A simulated provider makes decline and retry reproducible without payment credentials or real money.

The browser stores the cart locally, so it follows the browser rather than the account. Checkout validates price and stock against PostgreSQL. There are no pre-payment stock reservations. A competing purchase can sell the last key before confirmation, in which case the buyer returns to the cart. Session and order data persist in PostgreSQL across deployments.

Sign-in allows five attempts per minute for a normalized email address, plus a separate 20-attempt limit per source. Registration has its own counters. The identity limit can briefly delay the real account owner after repeated failures against that address. Known and unknown addresses receive the same failed sign-in and retry messages. The local HTTPS test checks the identity limit across client contexts with a database-backed cache. An approved check on Render used one synthetic identity through the ordinary ingress and observed five HTTP 422 responses followed by HTTP 429 with a 56-second retry delay. That run covers the identity limit on that path. The earlier proxy hypothesis and the separate source-IP limit on Render remain unverified.

## Local development

Use PHP 8.4 with `pdo_pgsql` and `mbstring`, Composer 2.11, Node 22.23, npm 10.9 and PostgreSQL 18. Create a local demo database such as `catalog` and a separate disposable `catalog_test` database. The database role running migrations needs permission to install `pg_trgm` and `fuzzystrmatch`. Copy `.env.example` to `.env` and set `DB_URL` to your local demo connection.

```sh
composer install
npm ci
php artisan key:generate
php artisan migrate
php artisan db:seed --class=DemoProductSeeder
php artisan db:seed --class=DemoCatalogSeeder
npm run build
php artisan serve
```

Visit `http://127.0.0.1:8000`. During development, run `npm run dev` alongside `php artisan serve` for hot reload.

Run `npm run test:release` for release-script tests. For the Laravel feature suite, build assets with `npm run build`, set the shell’s `DB_URL` to the disposable test database and run `php vendor/bin/phpunit`. The suite enforces the `_test` suffix.

The full browser suite tests secure session cookies over HTTPS. Install Chromium with `npx playwright install chromium`, set `PLAYWRIGHT_BASE_URL` to a seeded local HTTPS instance configured with `SESSION_SECURE_COOKIE=true`, then run `npm run test:browser`. Set `PLAYWRIGHT_LOCAL_TLS=true` for a self-signed local test certificate. CI sets up the production image and HTTPS proxy in `docker/smoke-test.sh`.

## CI

Catalog CI runs the release script tests, PHPUnit on disposable PostgreSQL, the production Docker image behind HTTPS and Chromium buyer journeys at 375 px and 1280 px. It covers conflicting purchase requests and the last available key, repeated inventory batches, a failed homepage feed, and recovery after a confirmed payment response is lost.

## Render and Neon

1. Keep Render auto-deploy off and use `/up` for the health check. Retain the current production environment settings and stable app key.
2. Set `NEON_MIGRATION_DB_URL` to the direct TLS migration connection and `RENDER_DEPLOY_HOOK_URL` to this service's hook in GitHub Actions secrets.
3. After Catalog CI passes on `main` and the release is approved, dispatch **Release storefront** on `main`. Use `seed_demo=false` and leave `restock_batch` blank for an ordinary release.
4. The workflow applies additive migrations, deploys the tested SHA, and waits for `/api/version` to attest that SHA before checking the live HTTPS routes. Free instances can take time to wake up. Apache binds to `0.0.0.0:$PORT` and startup performs no migrations or seeds.

Enable `seed_demo` to populate a new demo environment. To restock an existing demo deliberately, enter a new batch name in an approved release. The workflow adds ten keys to each stocked demo offer, skips the deliberate sold-out examples, and reports the inserted count. Reuse the same batch name to retry an interrupted run safely.

Development conversation records are kept in a separate submission archive with a milestone index. The archive is being checked for complete coverage before submission. Keep conversation records and infrastructure credentials outside Git.
