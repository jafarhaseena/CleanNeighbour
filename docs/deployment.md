# Deployment Guide (Vercel Frontend + Separate PHP Backend)

Standard **Vercel static hosting cannot execute PHP files**. CleanNeighbour separates deployment into two services connected over HTTPS:

1. **Frontend (`frontend/`)** → Deployed on **Vercel** (static HTML5, CSS3, Vanilla JS)
2. **Backend (`backend/`)** → Deployed on a **PHP 8+-compatible host** (Docker `php:8.2-apache` or cPanel/shared PHP)
3. **Database** → **Supabase PostgreSQL** (`sslmode=require`)

## 1. Push the Repository to GitHub

1. Create a repository named **`CleanNeighbour`** under `https://github.com/jafarhaseena`.
2. Initialize and push from the `CleanNeighbour/` folder:
   ```bash
   cd CleanNeighbour
   git init
   git add .
   git commit -m "Initial commit: CleanNeighbour full-stack repository"
   git branch -M main
   git remote add origin https://github.com/jafarhaseena/CleanNeighbour.git
   git push -u origin main
   ```
3. Before pushing, verify `backend/.env` is **not** staged (`git status`).

## 2. Deploy the PHP Backend (HTTPS)

### Option A: Docker Hosting (Render / Railway / Fly.io)

1. Create a new web service connected to your GitHub repo.
2. Set **Root Directory** to `backend` (uses `backend/Dockerfile` with `php:8.2-apache`, `libpq-dev`, `pdo_pgsql`, `pgsql`, `mod_rewrite`, and `mod_headers`).
3. Configure these environment variables in your host's dashboard:
   - `APP_ENV=production`
   - `APP_DEBUG=false`
   - `SUPABASE_DB_HOST`, `SUPABASE_DB_PORT`, `SUPABASE_DB_NAME`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`, `SUPABASE_DB_SSLMODE=require`
   - `ALLOWED_ORIGINS=https://YOUR-VERCEL-DOMAIN.vercel.app` (exact origin, no trailing slash, no wildcard `*`)
   - `SESSION_SECURE=true`
   - `SESSION_SAMESITE=None`
   - `CRON_SECRET=<long-random-secret>`
4. Deploy and record your PHP backend HTTPS URL (e.g., `https://your-php-api.example.com`).

### Option B: Traditional Shared / cPanel PHP Hosting

1. Upload `backend/` (keep secrets outside `public_html` when supported, and keep `.htaccess` blocking `.env`).
2. Enable `pdo_pgsql` and `pgsql` in **Select PHP Version → Extensions**.
3. Set environment variables via server config or a protected `backend/.env` file.

## 3. Deploy the Frontend to Vercel

1. Open `frontend/assets/js/api-config.js` and set `API_BASE_URL` to your deployed PHP backend HTTPS API URL (e.g., `https://your-php-api.example.com/api`). Commit and push that change.
2. In Vercel, click **Add New → Project** and import `jafarhaseena/CleanNeighbour`.
3. Set:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Other`
   - **Build Command:** *(empty)*
   - **Output Directory:** `.`
4. **Never** add `SUPABASE_DB_PASSWORD` or `CRON_SECRET` to Vercel Environment Variables.
5. Deploy and copy your Vercel HTTPS URL.
6. Confirm that exact Vercel URL is listed inside `ALLOWED_ORIGINS` on your PHP backend.

## 4. Cross-Site Cookie Notes

When Vercel (`vercel.app`) and the PHP backend live on different domains:

- Both must use **HTTPS**.
- Backend must send `HttpOnly; Secure; SameSite=None`.
- Some browsers with strict third-party cookie blocking (e.g., Safari ITP or Incognito modes) can block cross-site cookies. Using subdomains of one root domain (e.g., `www.yourdomain.com` and `api.yourdomain.com`) resolves this completely.

## 5. Schedule Daily Collection Reminders

Run `backend/cron/generate-reminders.php` once per day:

- **CLI Cron:**
  ```cron
  0 6 * * * php /var/www/html/backend/cron/generate-reminders.php
  ```
- **HTTPS Cron Service:** Send a daily `GET` or `POST` request to `https://YOUR-PHP-BACKEND/cron/generate-reminders.php` with header:
  ```text
  X-Cron-Secret: <YOUR_CRON_SECRET>
  ```
