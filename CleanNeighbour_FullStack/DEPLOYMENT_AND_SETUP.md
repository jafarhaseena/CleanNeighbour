# CleanNeighbour — Full-Stack Integration & Deployment Guide

**Architecture:**
- **Frontend (Vercel Static Hosting):** HTML5 + CSS3 + Vanilla JavaScript (`frontend/`)
- **Backend (Separate PHP 8+ Host):** PHP 8+, PDO_PGSQL, PHP sessions, CSRF, REST JSON API (`backend/`)
- **Online Database:** Supabase PostgreSQL (SSL required, no Supabase JS auth or direct browser DB calls)

---

## 1. Set Up Supabase PostgreSQL

1. Create a free project at `https://supabase.com`.
2. Open **SQL Editor** in your Supabase Dashboard.
3. Paste and run the complete contents of **`database/supabase-schema.sql`**.
   - Creates `users`, `schedules`, `complaints`, `complaint_updates`, `notifications`, triggers, indexes, and unique constraints (including duplicate reminder prevention via `dedupe_key`).
4. Copy your PostgreSQL connection details from **Project Settings → Database**:
   - Use the **Session Pooler** host if your PHP host uses IPv4 only.
5. Generate your first Administrator bcrypt password hash locally:
   ```bash
   php -r "echo password_hash('YourStrongAdminPassword!', PASSWORD_BCRYPT) . PHP_EOL;"
   ```
6. Insert your first Administrator manually in the Supabase SQL Editor using that generated hash (public registration only ever creates `resident` accounts).

---

## 2. Run Locally With XAMPP (PHP + Supabase)

1. Install **XAMPP** (PHP 8.1+ or 8.2+).
2. Enable PostgreSQL PDO extensions in `php.ini` (`C:\xampp\php\php.ini`):
   - Remove the leading `;` from:
     - `extension=pdo_pgsql`
     - `extension=pgsql`
3. Restart **Apache** in the XAMPP Control Panel.
4. Copy `backend/` to `C:\xampp\htdocs\CleanNeighbour\backend\`.
5. Copy `backend/.env.example` to `backend/.env` and fill in your real Supabase credentials:
   - `SUPABASE_DB_HOST=...`
   - `SUPABASE_DB_PORT=5432`
   - `SUPABASE_DB_NAME=postgres`
   - `SUPABASE_DB_USER=...`
   - `SUPABASE_DB_PASSWORD=...`
   - `SUPABASE_DB_SSLMODE=require`
   - `ALLOWED_ORIGINS=http://localhost,http://localhost:3000,http://localhost:5500`
   - `SESSION_SECURE=false`
   - `SESSION_SAMESITE=Lax`
6. Copy `frontend/` to `C:\xampp\htdocs\CleanNeighbour\frontend\`.
7. In `frontend/assets/js/api-config.js`, set:
   ```js
   const API_BASE_URL = 'http://localhost/CleanNeighbour/backend/api';
   ```
8. Open in your browser:
   - Frontend: `http://localhost/CleanNeighbour/frontend/index.html`
   - Backend CSRF check: `http://localhost/CleanNeighbour/backend/api/auth/csrf.php`

---

## 3. Deploy Frontend to Vercel

> Important: Ordinary **Vercel static hosting cannot execute PHP files**. Host only the `frontend/` folder on Vercel, and host `backend/` on a PHP-compatible server.

1. Push the `frontend/` directory (including `vercel.json`) to a GitHub repository.
2. Open Vercel → **Add New Project** → import the repository.
3. Set **Framework Preset:** `Other` (no build command needed; Output Directory: `.`).
4. Before deploying, update `assets/js/api-config.js` so `API_BASE_URL` points to your deployed PHP backend HTTPS URL (for example: `https://cleanneighbour-api.onrender.com/api`).
5. **Never** add Supabase database passwords or `CRON_SECRET` to Vercel environment variables.
6. Deploy and copy your final Vercel HTTPS URL (e.g., `https://cleanneighbour.vercel.app`).

---

## 4. Deploy PHP Backend Separately (HTTPS)

Option A — **Docker PHP Host (Render / Railway / Fly.io):**
1. Deploy the `backend/` folder using the included `backend/Dockerfile` (`php:8.2-apache` with `pdo_pgsql` enabled).
2. Add environment variables in the host dashboard (do NOT commit `.env`):
   - `SUPABASE_DB_HOST`, `SUPABASE_DB_PORT`, `SUPABASE_DB_NAME`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`, `SUPABASE_DB_SSLMODE=require`
   - `ALLOWED_ORIGINS=https://your-cleanneighbour.vercel.app`
   - `SESSION_SECURE=true`
   - `SESSION_SAMESITE=None`
   - `CRON_SECRET=<long-random-secret>`

Option B — **Traditional cPanel / Shared PHP Hosting:**
- Upload `backend/` outside `public_html` if possible (or keep `.htaccess` blocking `.env`), enable `pdo_pgsql` in **Select PHP Version**, and configure environment variables.

### Cross-Site Cookie Notes
When the frontend (`vercel.app`) and PHP backend (e.g., `onrender.com`) live on different domains:
- Both MUST use **HTTPS**.
- Backend cookies must use `HttpOnly; Secure; SameSite=None`.
- Some strict browsers (e.g., Safari ITP or Chrome Incognito blocking third-party cookies) may block cross-site cookies unless both frontend and backend share the same root domain (e.g., `www.cleanneighbour.lk` + `api.cleanneighbour.lk`).

---

## 5. Schedule Automatic 24-Hour & 7-Day Reminders

Configure a daily scheduled task on your PHP host:
- **CLI Cron:** `0 6 * * * php /var/www/html/backend/cron/generate-reminders.php`
- **HTTPS Cron Service:** Send a daily `GET`/`POST` to `https://YOUR-PHP-BACKEND/cron/generate-reminders.php` with header `X-Cron-Secret: <CRON_SECRET>`.

Reminders are inserted using PostgreSQL `ON CONFLICT (dedupe_key) DO NOTHING`, so duplicates are impossible and past dates (`collection_date < CURRENT_DATE`) are skipped.

---

## 6. Testing Checklist (Status in Current Container)

Because this preview environment does not execute PHP or hold your Supabase credentials, backend runtime tests are honestly marked **Not Tested**:

| Test Case | Status |
|---|---|
| Frontend HTML/CSS/JS syntax & relative links (27 pages) | Passed |
| Resident registration & duplicate email prevention (PHP/Supabase) | Not Tested (requires PHP + Supabase) |
| Resident & Admin login + password_verify() | Not Tested |
| Session regeneration & cross-domain cookies (CORS/SameSite=None) | Not Tested |
| CSRF validation on mutating API routes | Not Tested |
| Admin Schedule CRUD + weekday/duplicate validation | Not Tested |
| Complaint submission + dual notifications (resident + admin) | Not Tested |
| Complaint ownership check (resident cannot view another user's report) | Not Tested |
| Status update + `complaint_updates` audit history + resident alert | Not Tested |
| 24-hour & 7-day reminder cron job (duplicate prevention) | Not Tested |
| Logout destroys PHP session & cookie | Not Tested |
