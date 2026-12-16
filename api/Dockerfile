#syntax=docker/dockerfile:1.4
# Adapted from https://github.com/dunglas/symfony-docker

# Prod image
FROM php:8.4.28-fpm-alpine3.24 AS app_php

ENV APP_ENV=prod

WORKDIR /srv/app

# php extensions installer: https://github.com/mlocati/docker-php-extension-installer
COPY --from=mlocati/php-extension-installer --link /usr/bin/install-php-extensions /usr/local/bin/

# persistent / runtime deps (apk upgrade pulls Alpine fixes published after the base image)
# APK_CACHE_BUST (the build date, passed by the CD) invalidates this layer once a day: without it
# the GHA cache would replay an old apk upgrade and Trivy would flag fixes already in Alpine.
ARG APK_CACHE_BUST
RUN apk upgrade --no-cache && apk add --no-cache \
		acl \
		fcgi \
		file \
		gettext \
		git \
		curl \
		nghttp2 \
		libssl3 \
		libcrypto3 \
	;

RUN set -eux; \
    install-php-extensions \
    	intl \
    	zip \
    	apcu \
		opcache \
    ;

###> recipes ###
###> doctrine/doctrine-bundle ###
RUN set -eux; \
    install-php-extensions pdo_pgsql
###< doctrine/doctrine-bundle ###
###< recipes ###

RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY --link docker/php/conf.d/app.ini $PHP_INI_DIR/conf.d/
COPY --link docker/php/conf.d/app.prod.ini $PHP_INI_DIR/conf.d/

COPY --link docker/php/php-fpm.d/zz-docker.conf /usr/local/etc/php-fpm.d/zz-docker.conf
RUN mkdir -p /var/run/php

COPY --link docker/php/docker-healthcheck.sh /usr/local/bin/docker-healthcheck
RUN chmod +x /usr/local/bin/docker-healthcheck

HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD ["docker-healthcheck"]

COPY --link docker/php/docker-entrypoint.sh /usr/local/bin/docker-entrypoint
RUN chmod +x /usr/local/bin/docker-entrypoint

ENTRYPOINT ["docker-entrypoint"]
CMD ["php-fpm"]

# https://getcomposer.org/doc/03-cli.md#composer-allow-superuser
ENV COMPOSER_ALLOW_SUPERUSER=1
ENV PATH="${PATH}:/root/.composer/vendor/bin"

COPY --from=composer/composer:2-bin --link /composer /usr/bin/composer

# prevent the reinstallation of vendors at every changes in the source code
COPY composer.* symfony.* ./
RUN set -eux; \
	composer install --prefer-dist --no-dev --no-autoloader --no-scripts --no-progress; \
	composer clear-cache

# copy sources
COPY --link . .
RUN rm -Rf docker/

RUN set -eux; \
	mkdir -p var/cache var/log; \
	composer dump-autoload --classmap-authoritative --no-dev; \
	composer dump-env prod; \
	composer run-script --no-dev post-install-cmd; \
	chmod +x bin/console; sync

# Dev image
FROM app_php AS app_php_dev

ENV APP_ENV=dev XDEBUG_MODE=off
VOLUME /srv/app/var/

RUN rm $PHP_INI_DIR/conf.d/app.prod.ini; \
	mv "$PHP_INI_DIR/php.ini" "$PHP_INI_DIR/php.ini-production"; \
	mv "$PHP_INI_DIR/php.ini-development" "$PHP_INI_DIR/php.ini"

COPY --link docker/php/conf.d/app.dev.ini $PHP_INI_DIR/conf.d/

RUN set -eux; \
	install-php-extensions xdebug

RUN rm -f .env.local.php

# Build Caddy with the Mercure and Vulcain modules
FROM caddy:2.11.9-builder-alpine AS app_caddy_builder

# The builder image ships Go 1.27.3: force 1.27.4 for CVE-2026-97054 (net/http)
ENV GOTOOLCHAIN=go1.27.4

RUN xcaddy build \
	--with github.com/dunglas/mercure/caddy@v0.24.2 \
	--with github.com/dunglas/vulcain/caddy@v1.4.3 \
	--replace google.golang.org/grpc=google.golang.org/grpc@v1.83.2 \
	--replace github.com/getkin/kin-openapi=github.com/getkin/kin-openapi@v0.149.0 \
	--replace golang.org/x/net=golang.org/x/net@v0.62.0 \
	--replace github.com/go-jose/go-jose/v4=github.com/go-jose/go-jose/v4@v4.1.6 \
	--replace github.com/klauspost/compress=github.com/klauspost/compress@v1.20.5

# Caddy image
FROM caddy:2.11.9-alpine AS app_caddy

# apk upgrade pulls Alpine fixes published after the base image (see APK_CACHE_BUST in app_php)
ARG APK_CACHE_BUST
RUN apk upgrade --no-cache

WORKDIR /srv/app

COPY --from=app_caddy_builder --link /usr/bin/caddy /usr/bin/caddy
COPY --from=app_php --link /srv/app/public public/
COPY --link docker/caddy/Caddyfile /etc/caddy/Caddyfile

# The Mercure history is purged on every start (deployment)
CMD ["sh", "-c", "rm -f /data/mercure.db && exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile"]

FROM app_caddy as app_caddypreprod
COPY --link docker/caddy/Caddyfile.preprod /etc/caddy/Caddyfile
