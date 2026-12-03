FROM node:22.23.2-bookworm-slim@sha256:48e4b67d85f87bd551df43704e24d252f56cc5f8e9718841aace50f19948f0f9 AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts ./
COPY resources ./resources
RUN npm run build

FROM composer:2.11.3@sha256:5b2137f112f939a92788ceb5e55f54859d9dbf467a44037cf7760bdda949f365 AS composer-tool

FROM php:8.4.28-apache-bookworm@sha256:4920870fe522bc33b79781364545992d5a2c7f2a80ae06ff3ac657c486f2b8fb AS php-runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 libpq-dev \
    && docker-php-ext-install -j"$(nproc)" pdo_pgsql opcache \
    && apt-get purge -y --auto-remove libpq-dev \
    && rm -rf /var/lib/apt/lists/* \
    && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

FROM php-runtime AS php-build
WORKDIR /app
ENV COMPOSER_ALLOW_SUPERUSER=1
COPY --from=composer-tool /usr/bin/composer /usr/local/bin/composer
RUN apt-get update \
    && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*
COPY composer.json composer.lock artisan ./
COPY app ./app
COPY bootstrap ./bootstrap
COPY config ./config
COPY database ./database
COPY public ./public
COPY routes ./routes
COPY storage ./storage
COPY resources/views ./resources/views
COPY --from=frontend /app/public/build ./public/build

FROM php-build AS test
COPY phpunit.xml ./
COPY tests ./tests
RUN composer validate --strict && composer install --prefer-dist --no-interaction --no-progress
CMD ["php", "vendor/bin/phpunit"]

FROM php-build AS production-build
RUN composer install --no-dev --prefer-dist --no-interaction --no-progress --optimize-autoloader

FROM php-runtime AS production
WORKDIR /app
ENV APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr \
    SESSION_DRIVER=database \
    SESSION_SECURE_COOKIE=true \
    PORT=10000
COPY --from=production-build /app /app
COPY docker/ports.conf /etc/apache2/ports.conf
COPY docker/catalog.conf /etc/apache2/sites-available/000-default.conf
COPY docker/workers.conf /etc/apache2/conf-enabled/storefront-workers.conf
RUN a2enmod headers && chown -R www-data:www-data storage bootstrap/cache
EXPOSE 10000
CMD ["apache2-foreground"]
