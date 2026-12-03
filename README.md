# Night Arcade

An Eneba internship demo. Laravel serves the React catalog and reads PostgreSQL at `GET /api/catalog`. `GET /up` checks application health.

## Local development

Use PHP 8.4 with `pdo_pgsql`, Composer 2.11, Node 22.23 and npm 10.9. Create a local PostgreSQL database, copy `.env.example` to `.env` and set its `DB_URL`. Keep the local demo and test databases separate.

```sh
composer install
npm ci
php artisan key:generate
php artisan migrate
php artisan db:seed --class=DemoProductSeeder
npm run build
php artisan serve
```

During development, run `npm run dev` alongside `php artisan serve` for hot reload. To run the feature suite, point `DB_URL` at a disposable database ending in `_test`, run `npm run build` and then `php vendor/bin/phpunit`.

## CI

Catalog CI builds the frontend, runs PHPUnit on disposable PostgreSQL, builds the Apache/PHP production image, and tests `/up` on an alternate port, the React shell and assets over HTTPS, and a real PostgreSQL catalog read.

## Render and Neon

1. After Catalog CI passes on `main`, add the Neon production **direct** TLS URI as the GitHub Actions secret `NEON_MIGRATION_DB_URL`. Dispatch **Migrate Neon production** on `main`. Enable `seed_demo` for the first bootstrap. Record the successful run's commit SHA.
2. Create a Render Free Docker web service linked to `main`. Set the health path to `/up` and disable auto-deploy. Choose the closest region to the Neon database.
3. Configure `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=<public HTTPS origin>`, a stable `APP_KEY`, `DB_CONNECTION=pgsql`, `DB_URL=<direct Neon TLS URI>`, `SESSION_DRIVER=database`, `SESSION_SECURE_COOKIE=true` and `LOG_CHANNEL=stderr` in Render. Generate the app key locally with `php artisan key:generate --show` and enter it directly in Render.
4. Deploy the commit from the successful migration run and check `/up`, `/api/catalog`, and the product on the homepage. Free instances can take time to wake up. Apache binds to `0.0.0.0:$PORT`. Run each migration and any explicit demo seed through the migration workflow.

The demo has no real purchases. Keep connection strings, keys and transcripts outside Git.
