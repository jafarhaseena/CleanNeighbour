# Optional Dockerfile for deploying the CleanNeighbour PHP 8.2 Backend
# Works on Render, Railway, Fly.io, DigitalOcean App Platform, or any Docker host.
# Note: Ordinary Vercel STATIC hosting does NOT execute PHP directly.

FROM php:8.2-apache

# Install PostgreSQL client headers and enable PDO_PGSQL
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq-dev \
  && docker-php-ext-install pdo pdo_pgsql pgsql \
  && a2enmod rewrite headers \
  && rm -rf /var/lib/apt/lists/*

# Copy backend files into Apache web root
COPY . /var/www/html/

# Restrict direct HTTP access to .env files and internal folders
RUN printf '<FilesMatch "^\\.env">\nRequire all denied\n</FilesMatch>\n' > /var/www/html/.htaccess \
  && chown -R www-data:www-data /var/www/html

EXPOSE 80
CMD ["apache2-foreground"]
