# Local Hostinger-like environment for the photo panel: Apache honours .htaccess, PHP has GD (WebP), EXIF,
# fileinfo and mbstring, and limits match what the README asks to set in hPanel.
FROM php:8.5-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends libjpeg62-turbo-dev libpng-dev libwebp-dev \
    && docker-php-ext-configure gd --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" gd exif \
    && rm -rf /var/lib/apt/lists/*

RUN a2enmod rewrite headers \
    && sed -ri 's#(<Directory /var/www/>[^<]*AllowOverride) None#\1 All#' /etc/apache2/apache2.conf

COPY php.ini /usr/local/etc/php/conf.d/panel.ini
