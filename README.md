# Night Arcade

An indie game marketplace for the Eneba internship assignment. Laravel serves the React storefront and the PostgreSQL-backed homepage, catalog and seller-offer API. All game art was originally generated for Night Arcade and is served as local WebP.

## Try the demo

Open the [public storefront](https://eneba-internship-2027-ouc5.onrender.com/), choose a platform or search for Neon Divide, and compare seller offers on its product page. Add one to your cart, create a demo account and review checkout. Try declining first, then approve to see your demo key and revisit it from Orders. Use a throwaway email address and a password you use only for this demo.

The demo sells one key per selected offer per order and uses EUR throughout. Payments and keys are simulated. The scope is a buyer storefront with seeded sellers. Checkout uses a PostgreSQL transaction to assign keys and return the same receipt when a buyer retries the same confirmation.

## Local development

Use PHP 8.4 with `pdo_pgsql`, Composer 2.11, Node 22.23 and npm 10.9. Create a local PostgreSQL database, copy `.env.example` to `.env` and set its `DB_URL`. Keep the local demo and test databases separate.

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

During development, run `npm run dev` alongside `php artisan serve` for hot reload. To run the feature suite, use PostgreSQL 18 with `pg_trgm` and point `DB_URL` at a disposable database ending in `_test`. Run `npm run build` and then `php vendor/bin/phpunit`.

## CI

Catalog CI runs the release script tests, PHPUnit on disposable PostgreSQL, the production Docker image over HTTPS, and Chromium buyer journeys at 375 px and 1280 px. The browser test suite uses the same seeded app and tests that a failed homepage feed leaves other feeds navigable.

## Render and Neon

1. Keep Render auto-deploy off and use `/up` for the health check. Retain the current production environment settings and stable app key.
2. Set `NEON_MIGRATION_DB_URL` to the direct TLS migration connection and `RENDER_DEPLOY_HOOK_URL` to this service's hook in GitHub Actions secrets.
3. After Catalog CI passes on `main`, dispatch **Release storefront** on `main`. Enable `seed_demo` for the initial storefront release. Later runs default to schema migration and app deploy.
4. The workflow applies additive migrations, deploys the tested SHA, and waits for `/api/version` to attest that SHA before checking the live HTTPS routes. Free instances can take time to wake up. Apache binds to `0.0.0.0:$PORT` and startup performs no migrations or seeds.

Enable `seed_demo` once for the catalog-polish release to insert the new games and the `catalog-polish-v1` stock batch. To add stock intentionally later, run `php artisan demo:restock <new-batch-name>` in an authorized environment against the target database. A new batch adds ten keys to each stocked demo offer and skips the deliberate sold-out examples. Reusing the batch name is safe after purchases. The command reports inserted counts.

The complete development conversations accompany the submission as a separate private archive with an index linking each session to its milestone. Keep that archive and infrastructure credentials outside Git.
