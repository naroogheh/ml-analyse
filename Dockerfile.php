FROM php:8.3-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends libcurl4-openssl-dev \
    && docker-php-ext-install curl \
    && rm -rf /var/lib/apt/lists/*

COPY docker/php/uploads.ini /usr/local/etc/php/conf.d/uploads.ini
COPY index.php api.php /var/www/html/
COPY assets/ /var/www/html/assets/

RUN chown -R www-data:www-data /var/www/html

EXPOSE 80
