# Night Arcade

An indie game marketplace for the Eneba internship assignment. Laravel serves the React storefront and the PostgreSQL-backed homepage, catalog and seller-offer API. All game art was originally generated for Night Arcade and is served as local WebP.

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

The demo has no real purchases. Keep connection strings, keys and transcripts outside Git.
