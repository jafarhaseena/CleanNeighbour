# Installation Guide (Local Development)

This guide helps you set up **CleanNeighbour** locally using **XAMPP**, **Visual Studio Code**, and **Supabase PostgreSQL**.

## 1. Prerequisites

- **XAMPP** with PHP 8.1+ or 8.2+
- **Visual Studio Code**
- **Git** (optional, for cloning from GitHub)
- A **Supabase** project with the schema imported (see [`database-setup.md`](database-setup.md))

## 2. Download or Clone the Project

```bash
git clone https://github.com/jafarhaseena/CleanNeighbour.git
```

Place the `CleanNeighbour` folder inside XAMPP's web root:

- **Windows:** `C:\xampp\htdocs\CleanNeighbour\`
- **macOS:** `/Applications/XAMPP/htdocs/CleanNeighbour/`
- **Linux:** `/opt/lampp/htdocs/CleanNeighbour/`

## 3. Enable PostgreSQL PDO Extensions in XAMPP

Supabase uses PostgreSQL, so PHP must have `pdo_pgsql` and `pgsql` enabled:

1. Open the **XAMPP Control Panel**.
2. Next to **Apache**, click **Config → PHP (`php.ini`)**.
3. Search for these two lines and remove the leading `;`:
   ```ini
   extension=pdo_pgsql
   extension=pgsql
   ```
4. Save `php.ini`.
5. Stop and start **Apache** in the XAMPP Control Panel.
6. Verify in a terminal:
   ```bash
   php -m | grep pgsql
   ```
   You should see `pdo_pgsql` and `pgsql`.

## 4. Configure Backend Environment Variables

1. Copy `backend/.env.example` to `backend/.env`:
   - Windows PowerShell: `Copy-Item backend\.env.example backend\.env`
   - macOS/Linux: `cp backend/.env.example backend/.env`
2. Open `backend/.env` in VS Code and enter your Supabase PostgreSQL values:
   ```env
   APP_ENV=development
   APP_DEBUG=false

   SUPABASE_DB_HOST=aws-0-REGION.pooler.supabase.com
   SUPABASE_DB_PORT=5432
   SUPABASE_DB_NAME=postgres
   SUPABASE_DB_USER=postgres.YOUR_PROJECT_REF
   SUPABASE_DB_PASSWORD=YOUR_REAL_SUPABASE_PASSWORD
   SUPABASE_DB_SSLMODE=require

   ALLOWED_ORIGINS=http://localhost,http://localhost:3000,http://localhost:5500
   SESSION_SECURE=false
   SESSION_SAMESITE=Lax
   SESSION_COOKIE_DOMAIN=
   CRON_SECRET=GENERATE_A_LONG_RANDOM_STRING
   ```
3. Never commit `backend/.env` to GitHub (`.gitignore` already blocks it).

## 5. Point the Frontend to Your Local PHP API

Open `frontend/assets/js/api-config.js` and update `API_BASE_URL` (or set `window.CLEANNEIGHBOUR_API_URL`):

```js
const API_BASE_URL = 'http://localhost/CleanNeighbour/backend/api';
```

Once changed from the placeholder URL, `CNApi.IS_LIVE_API` automatically becomes `true` and connects all 27 pages to your PHP backend.

## 6. Run and Verify Locally

Open in your browser:

- Public Website: `http://localhost/CleanNeighbour/frontend/index.html`
- PHP API Health / CSRF Check: `http://localhost/CleanNeighbour/backend/api/auth/csrf.php`
  - Expected JSON response: `{"ok":true,"csrf_token":"...","user":null}`
