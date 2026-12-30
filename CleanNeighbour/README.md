# CleanNeighbour

**A Web-Based Community Waste Collection Schedule and Missed Pickup Reporting System**

<!-- PROJECT BANNER PLACEHOLDER -->
![CleanNeighbour Project Banner Placeholder](docs/screenshots/banner-placeholder.png)
> *Banner Placeholder: Replace `docs/screenshots/banner-placeholder.png` with a wide banner image showing the CleanNeighbour home page and dashboard.*

---

## Introduction

**CleanNeighbour** is a full-stack, web-based community waste collection management system developed as a university Software Engineering project for the **BICT Honours** degree (**Module: TICT3153 – Software Engineering**) at the **University of Vavuniya, Sri Lanka**.

It combines a 27-page **HTML5, CSS3, and Vanilla JavaScript** frontend with a **PHP 8+ REST API backend** (`PDO_PGSQL`) connected over SSL to a **Supabase PostgreSQL** database. The frontend is structured for **Vercel** static hosting while the PHP backend runs separately on **PHP-compatible hosting** (or locally via **XAMPP**).

---

## Project Objectives

1. Provide residents with one reliable portal to check waste collection schedules by area, day, date, and waste type.
2. Deliver automatic, duplicate-free **24-hour** and **7-day** upcoming collection reminders.
3. Give residents a structured way to report missed garbage pickups and track complaint progress in real time.
4. Provide administrators with tools to manage schedules, review complaints, update statuses with audit history, monitor resident records, and receive alerts.
5. Maintain clean separation between frontend UI, PHP backend business logic, and PostgreSQL data storage with strong security practices.

---

## Problem Statement

Many residential communities rely on informal notices or word of mouth to learn garbage collection times. When schedules change or a truck misses a pickup, residents lack a transparent channel to verify upcoming pickups, report missed collections, or confirm whether municipal staff have acted on their complaints.

---

## Proposed Solution

CleanNeighbour centralizes waste collection operations into two role-based web modules backed by a shared PostgreSQL database:

- **Public Website (8 pages):** Explains the system, waste sorting guidelines, how it works, contact info, and provides dedicated entry points for registration, resident login, and admin login.
- **Resident Portal (9 pages):** Enables registered residents to check schedules, view upcoming reminders, submit missed-pickup complaints, monitor complaint timelines, read notifications, and manage profiles/passwords.
- **Administrator Portal (10 pages):** Enables administrators to view KPIs, add/edit/delete schedules with strict validation, manage all complaints and status histories, view resident accounts, read alerts, and manage profiles/passwords.

---

## Key Features

- Separate role-based authentication and sessions for **Residents** and **Administrators**
- Public collection schedule preview powered by `/api/public/schedules.php`
- Full schedule filtering by search query, area, and waste type
- Strict schedule validation: weekday-to-date match, `end_time > start_time`, and duplicate route blocking
- Automated 24-hour and 7-day collection reminders (past dates strictly skipped, duplicates prevented via `dedupe_key`)
- Missed pickup reporting with full audit trail (`complaint_updates`)
- Dual complaint notifications (confirmation to resident + alerts to active administrators)
- Demo fallback mode built into frontend JS when `API_BASE_URL` is still set to its placeholder (automatically switches to live PHP API mode once configured)

---

## Resident Module

Pages under `frontend/resident/`:

| Page | Purpose |
|---|---|
| `dashboard.html` | KPI summary, next scheduled pickup, recent complaints, and recent notifications |
| `schedules.html` | Search and filter upcoming waste collection schedules |
| `reminders.html` | View upcoming 24-hour and 7-day collection reminders |
| `report-complaint.html` | Submit a missed pickup complaint with area, waste type, date, subject, and description |
| `complaints.html` | View, search, and filter the resident's own complaints only |
| `complaint-details.html` | Inspect complaint details and full status update timeline |
| `notifications.html` | View notifications and mark individual or all notifications as read |
| `profile.html` | View and update full name, phone number, and collection area |
| `change-password.html` | Change account password after verifying the current password |

---

## Administrator Module

Pages under `frontend/admin/`:

| Page | Purpose |
|---|---|
| `dashboard.html` | 6 KPIs, complaint status distribution chart, recent complaints, schedules, and alerts |
| `schedules.html` | View, search, filter, and delete collection schedules |
| `add-schedule.html` | Add a new collection schedule with strict date/day/time/duplicate validation |
| `edit-schedule.html` | Edit an existing collection schedule |
| `complaints.html` | View, search, and filter all resident complaints |
| `complaint-details.html` | Update complaint status (`Pending`, `In Progress`, `Resolved`) and post admin notes |
| `residents.html` | View registered residents and their complaint counts |
| `notifications.html` | Read and manage administrator notifications |
| `profile.html` | View and update administrator profile details |
| `change-password.html` | Change administrator password securely |

---

## Collection Reminder System

Implemented in `backend/includes/functions.php` (`cn_generate_collection_reminders()`) and scheduled via `backend/cron/generate-reminders.php`:

- Scans schedules where `collection_date >= CURRENT_DATE` and `collection_date <= CURRENT_DATE + 7 days`.
- Classifies today/tomorrow pickups as **`reminder_24h`** and 2–7 day pickups as **`reminder_7d`**.
- Matches schedules to active residents in the corresponding collection area.
- Uses a unique PostgreSQL `dedupe_key` (`reminder_24h_{user_id}_{schedule_id}` or `reminder_7d_{user_id}_{schedule_id}`) with `ON CONFLICT (dedupe_key) DO NOTHING` so duplicate reminders are never created.
- Triggered automatically when a resident logs in, opens `reminders.html`, when an admin creates a schedule, or daily via CLI/HTTPS cron.

---

## Complaint Notification System

1. **New Resident Registration (`register.php`):** Notifies all active administrators (`resident_activity`).
2. **Complaint Submission (`resident/complaints.php`):** Runs inside a database transaction — creates the complaint, records an initial `Pending` entry in `complaint_updates`, sends a confirmation to the resident (`complaint_submitted`), and alerts all active administrators (`new_complaint`).
3. **Status Update (`admin/complaint-details.php`):** Runs inside a database transaction — updates `complaints.status` and `admin_comment`, logs old/new status and admin note in `complaint_updates`, and notifies the complaint owner (`status_update`).

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (no framework) |
| Backend | PHP 8+, PDO (`pdo_pgsql`), PHP Sessions, REST JSON API |
| Database | Supabase PostgreSQL (SSL required: `sslmode=require`) |
| Frontend Hosting | Vercel (static hosting) |
| Backend Hosting | Separate PHP 8+-compatible hosting (Docker `php:8.2-apache` or cPanel/shared PHP) |
| Local Development | XAMPP (Apache + PHP 8+) and Visual Studio Code |

> Note: Standard Vercel static hosting cannot run PHP files. Only `frontend/` is deployed to Vercel; `backend/` must run on a separate PHP server.

---

## System Architecture

```text
+-----------------------------------+
|  Browser (Resident / Admin User)  |
+-----------------+-----------------+
                  |  HTTPS (HTML/CSS/JS)
                  v
+-----------------------------------+
|   Frontend (Vercel Static Host)   |
|   frontend/ (27 HTML + CSS + JS)  |
+-----------------+-----------------+
                  |  Fetch JSON + credentials: 'include'
                  |  Header: X-CSRF-Token (mutating requests)
                  v
+-----------------------------------+
|   PHP 8+ Backend (Separate Host)  |
|   backend/api/* (REST JSON API)   |
|   Sessions + RBAC + CSRF + CORS   |
+-----------------+-----------------+
                  |  PDO_PGSQL over SSL (sslmode=require)
                  v
+-----------------------------------+
|       Supabase PostgreSQL         |
|  users, schedules, complaints,    |
|  complaint_updates, notifications |
+-----------------------------------+
```

---

## Database Design

Full SQL schema: [`database/supabase-schema.sql`](database/supabase-schema.sql)

| Table | Primary Key | Description |
|---|---|---|
| `users` | `user_id` (`BIGSERIAL`) | Residents and administrators (`role`: `resident` or `admin`), unique email, bcrypt password hash, area, phone, account status |
| `schedules` | `schedule_id` (`BIGSERIAL`) | Waste collection routes with area, waste type, day, date, time window (`end_time > start_time`), unique `(area, waste_type, collection_date)` |
| `complaints` | `complaint_id` (`BIGSERIAL`) | Missed pickup reports linked to a resident, with status (`Pending`, `In Progress`, `Resolved`) and admin comment |
| `complaint_updates` | `update_id` (`BIGSERIAL`) | Audit history/timeline recording old status, new status, admin comment, and timestamp |
| `notifications` | `notification_id` (`BIGSERIAL`) | Collection reminders and complaint/activity alerts with unique `dedupe_key` |

A reusable PostgreSQL trigger function `set_updated_at()` automatically updates `updated_at` on `users`, `schedules`, and `complaints`.

---

## Database Relationships

- **`users` (1) → (many) `schedules`** via `schedules.created_by` (`ON DELETE RESTRICT`)
- **`users` (1) → (many) `complaints`** via `complaints.user_id` (`ON DELETE CASCADE`)
- **`complaints` (1) → (many) `complaint_updates`** via `complaint_updates.complaint_id` (`ON DELETE CASCADE`)
- **`users` (1) → (many) `complaint_updates`** via `complaint_updates.admin_id` (`ON DELETE SET NULL`)
- **`users` (1) → (many) `notifications`** via `notifications.user_id` (`ON DELETE CASCADE`)
- **`complaints` (0/1) → (many) `notifications`** via `notifications.complaint_id` (`ON DELETE CASCADE`)
- **`schedules` (0/1) → (many) `notifications`** via `notifications.schedule_id` (`ON DELETE CASCADE`)

---

## Project Folder Structure

```text
CleanNeighbour/
├── frontend/
│   ├── index.html
│   ├── about.html
│   ├── how-it-works.html
│   ├── collection-info.html
│   ├── contact.html
│   ├── login.html
│   ├── register.html
│   ├── admin-login.html
│   ├── vercel.json
│   ├── resident/
│   │   ├── dashboard.html
│   │   ├── schedules.html
│   │   ├── reminders.html
│   │   ├── report-complaint.html
│   │   ├── complaints.html
│   │   ├── complaint-details.html
│   │   ├── notifications.html
│   │   ├── profile.html
│   │   └── change-password.html
│   ├── admin/
│   │   ├── dashboard.html
│   │   ├── schedules.html
│   │   ├── add-schedule.html
│   │   ├── edit-schedule.html
│   │   ├── complaints.html
│   │   ├── complaint-details.html
│   │   ├── residents.html
│   │   ├── notifications.html
│   │   ├── profile.html
│   │   └── change-password.html
│   └── assets/
│       ├── css/ (style.css, dashboard.css, responsive.css)
│       ├── js/ (api-config.js, demo-data.js, main.js, resident.js, admin.js)
│       └── images/ (hero-community.jpg, waste-sorting.jpg, collection-truck.jpg)
├── backend/
│   ├── config/ (env.php, database.php)
│   ├── includes/ (auth.php, cors.php, csrf.php, functions.php)
│   ├── api/
│   │   ├── auth/ (csrf.php, register.php, login.php, admin-login.php, logout.php)
│   │   ├── public/ (schedules.php)
│   │   ├── resident/ (dashboard.php, schedules.php, reminders.php, complaints.php, complaint-details.php, notifications.php, profile.php, change-password.php)
│   │   └── admin/ (dashboard.php, schedules.php, complaints.php, complaint-details.php, residents.php, notifications.php, profile.php, change-password.php)
│   ├── cron/ (generate-reminders.php)
│   ├── Dockerfile
│   └── .env.example
├── database/
│   ├── supabase-schema.sql
│   └── migrations/
├── docs/
│   ├── installation.md
│   ├── database-setup.md
│   ├── deployment.md
│   ├── api-documentation.md
│   ├── testing.md
│   ├── user-guide.md
│   ├── screenshots.md
│   └── screenshots/
├── README.md
├── .gitignore
└── LICENSE
```

---

## Prerequisites

- **Git** and a **GitHub** account
- **XAMPP** with PHP 8.1+ (for local execution)
- **Visual Studio Code** (recommended editor)
- **Supabase** account (free tier) for PostgreSQL hosting
- **Vercel** account for static frontend deployment
- A **PHP-compatible host** (e.g., Render/Railway/Fly.io using `backend/Dockerfile`, or cPanel/shared PHP hosting with `pdo_pgsql`)

---

## Installation Instructions

Full beginner guide: [`docs/installation.md`](docs/installation.md)

```bash
# 1. Clone the repository (after pushing CleanNeighbour to GitHub)
git clone https://github.com/jafarhaseena/CleanNeighbour.git
cd CleanNeighbour

# 2. Copy the backend environment template
cp backend/.env.example backend/.env
```

On Windows PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
```

---

## Supabase Database Setup

Full guide: [`docs/database-setup.md`](docs/database-setup.md)

1. Create a new project in [Supabase](https://supabase.com).
2. Open **SQL Editor → New Query**.
3. Copy and paste the full contents of `database/supabase-schema.sql` and click **Run**.
4. Open **Project Settings → Database** to copy your connection host, port, database name, and user (use the **Session Pooler** host if your PHP server uses IPv4 only).
5. Generate a bcrypt password hash for your first administrator account using PHP:

```bash
php -r "echo password_hash('CHANGE_THIS_STRONG_PASSWORD', PASSWORD_BCRYPT) . PHP_EOL;"
```

6. Run an `INSERT` in the Supabase SQL Editor using that generated hash (never commit plaintext passwords). See the commented template at the bottom of `database/supabase-schema.sql`.

---

## PHP Backend Configuration

1. Open `backend/.env` and fill in your Supabase PostgreSQL settings (see [Environment Variables](#environment-variables)).
2. Confirm PHP extensions `pdo_pgsql` and `pgsql` are enabled in your PHP environment:

```bash
php -m | grep pgsql
```

3. For local HTTP testing, keep `SESSION_SECURE=false` and `SESSION_SAMESITE=Lax`.
4. For production cross-domain HTTPS (Vercel + separate PHP host), set `SESSION_SECURE=true` and `SESSION_SAMESITE=None`.

---

## Frontend Setup

The frontend communicates with the PHP backend via **`frontend/assets/js/api-config.js`**.

Open `frontend/assets/js/api-config.js` and replace `DEFAULT_PLACEHOLDER` (or define `window.CLEANNEIGHBOUR_API_URL` before loading scripts) with your real PHP API URL:

```js
// Local XAMPP example:
const DEFAULT_PLACEHOLDER = 'https://YOUR-PHP-BACKEND-DOMAIN.com/api';
// Set window.CLEANNEIGHBOUR_API_URL = 'http://localhost/CleanNeighbour/backend/api'
// OR replace the value directly in API_BASE_URL:
const API_BASE_URL = 'http://localhost/CleanNeighbour/backend/api';
```

> **Important:** When `API_BASE_URL` is changed from the placeholder URL, `CNApi.IS_LIVE_API` automatically switches to `true`, disabling demo fallback data and calling your PHP REST API with `credentials: 'include'` and `X-CSRF-Token`.

Never place database passwords, service-role keys, or `CRON_SECRET` inside `frontend/`.

---

## Local XAMPP Execution

1. Install and open **XAMPP** (PHP 8.1+).
2. Click **Config → PHP (`php.ini`)** next to Apache, uncomment:
   ```ini
   extension=pdo_pgsql
   extension=pgsql
   ```
3. Save `php.ini` and restart **Apache**.
4. Copy the `CleanNeighbour/` folder into `C:\xampp\htdocs\CleanNeighbour\`.
5. Ensure `backend/.env` has your Supabase credentials and `ALLOWED_ORIGINS=http://localhost`.
6. Update `frontend/assets/js/api-config.js` to point to `http://localhost/CleanNeighbour/backend/api`.
7. Open in your browser:
   - Website: `http://localhost/CleanNeighbour/frontend/index.html`
   - CSRF check: `http://localhost/CleanNeighbour/backend/api/auth/csrf.php`

---

## Vercel Frontend Deployment

Full guide: [`docs/deployment.md`](docs/deployment.md)

1. Push this repository to `https://github.com/jafarhaseena/CleanNeighbour`.
2. In Vercel, click **Add New → Project** and import `CleanNeighbour`.
3. Set **Root Directory** to `frontend`.
4. Set **Framework Preset** to `Other` (no build command required).
5. Ensure `frontend/assets/js/api-config.js` points to your deployed HTTPS PHP backend API URL.
6. Do **not** add database credentials or `CRON_SECRET` to Vercel Environment Variables.
7. Deploy and note your live Vercel URL (add it to `ALLOWED_ORIGINS` on your PHP host).

*Live deployment URL: Not yet deployed — add your Vercel URL here after deployment.*

---

## PHP Backend Deployment

Deploy `backend/` to a PHP 8+-compatible HTTPS host:

- **Option A — Docker Host (Render / Railway / Fly.io):** Use the included `backend/Dockerfile` (`php:8.2-apache` with `libpq-dev`, `pdo_pgsql`, `pgsql`, `mod_rewrite`, and `mod_headers`). Set environment variables in the host dashboard (do not upload `.env`).
- **Option B — Shared/cPanel PHP Hosting:** Upload `backend/` (prefer placing config outside `public_html` when supported), enable `pdo_pgsql` in **Select PHP Version**, and set environment variables.

To trigger daily reminders automatically, configure a cron job calling `backend/cron/generate-reminders.php` via CLI or HTTPS with header `X-Cron-Secret: <CRON_SECRET>`.

*Live backend URL: Not yet deployed — add your PHP backend HTTPS URL here after deployment.*

---

## Environment Variables

Template file: [`backend/.env.example`](backend/.env.example)

| Variable | Description | Example / Default |
|---|---|---|
| `APP_ENV` | Application mode | `development` or `production` |
| `APP_DEBUG` | Debug flag (keep `false` in production) | `false` |
| `SUPABASE_DB_HOST` | Supabase PostgreSQL host (Session Pooler for IPv4) | `db.YOUR-PROJECT-REF.supabase.co` |
| `SUPABASE_DB_PORT` | PostgreSQL port | `5432` |
| `SUPABASE_DB_NAME` | Database name | `postgres` |
| `SUPABASE_DB_USER` | Database user | `postgres` |
| `SUPABASE_DB_PASSWORD` | Database password (**secret — never commit**) | *(set locally / host dashboard)* |
| `SUPABASE_DB_SSLMODE` | Enforce SSL connection | `require` |
| `ALLOWED_ORIGINS` | Comma-separated CORS origin allowlist (no wildcards) | `https://your-app.vercel.app,http://localhost` |
| `SESSION_SECURE` | HTTPS-only cookie flag (`true` in production) | `false` (local HTTP) / `true` (HTTPS) |
| `SESSION_SAMESITE` | Cookie `SameSite` policy | `Lax` (local) / `None` (cross-domain HTTPS) |
| `SESSION_COOKIE_DOMAIN` | Optional cookie domain override | *(empty)* |
| `CRON_SECRET` | Secret header value for HTTPS cron execution | *(long random string)* |

---

## Security Features

- **Password Hashing:** `password_hash(..., PASSWORD_BCRYPT)` and `password_verify()` (no plaintext passwords anywhere).
- **Parameterized Queries:** All SQL uses PDO prepared statements with `ATTR_EMULATE_PREPARES => false`.
- **SSL Database Connections:** Enforces `sslmode=require` to Supabase PostgreSQL.
- **Session Hardening:** `HttpOnly` cookie, session ID regeneration on login, strict `resident` vs `admin` role guards, ownership filtering (`WHERE user_id = :uid`) on resident records.
- **CSRF Protection:** Per-session CSRF tokens validated via `hash_equals()` (`X-CSRF-Token` header) on all state-changing API routes.
- **Strict CORS Allowlist:** Only configured `ALLOWED_ORIGINS` are permitted with credentials (never `*`).
- **Secret Protection:** `.env` is excluded by `.gitignore`, database errors are logged server-side only, and `.htaccess` blocks direct HTTP access to `.env` in Apache/Docker.

---

## Testing

Full checklist: [`docs/testing.md`](docs/testing.md)

| Area | Status | Notes |
|---|---|---|
| Frontend HTML files (27 pages) & relative links | Passed | Verified locally in build check (0 broken links) |
| Frontend JS syntax (`node --check`, 5 files) | Passed | Syntax checked with no errors |
| Static credential/CORS pattern check | Passed | No hardcoded DB passwords or wildcard CORS |
| PHP 8+ syntax & API execution | **Not Tested** | No PHP runtime available in current environment |
| Supabase PostgreSQL schema & PDO SSL connection | **Not Tested** | Requires user Supabase project credentials |
| Cross-domain Vercel ↔ PHP cookies & CSRF flow | **Not Tested** | Requires live HTTPS deployments |
| Cron reminder generation & deduplication | **Not Tested** | Requires PHP + Supabase |

Do not mark unexecuted backend/database tests as passed until verified in your XAMPP/live environment.

---

## Screenshots

See [`docs/screenshots.md`](docs/screenshots.md) for the full list of screenshot placeholders to capture and add inside `docs/screenshots/`.

- Home Page — *Placeholder: `docs/screenshots/home-page.png`*
- Collection Information Page — *Placeholder: `docs/screenshots/collection-info.png`*
- Resident Dashboard — *Placeholder: `docs/screenshots/resident-dashboard.png`*
- Report Missed Pickup Form — *Placeholder: `docs/screenshots/report-complaint.png`*
- Admin Dashboard — *Placeholder: `docs/screenshots/admin-dashboard.png`*
- Admin Schedule Management — *Placeholder: `docs/screenshots/admin-schedules.png`*

---

## Future Improvements

- Persist optional missed-pickup complaint photos to Supabase Storage or protected backend disk storage (currently UI-only).
- Add email/SMS notifications for collection reminders and complaint status changes.
- Integrate interactive neighborhood route maps and GPS truck tracking.
- Export PDF/CSV monthly complaint and collection performance reports for municipal officers.
- Add automated PHPUnit and end-to-end browser tests in GitHub Actions.

---

## Contributors

- **Jafarullah Jafarul Haseena** — Developer & Project Author ([GitHub: @jafarhaseena](https://github.com/jafarhaseena))

*(Add team members or supervisor details here if applicable.)*

---

## Academic Project Information

- **Project Name:** CleanNeighbour
- **Project Title:** A Web-Based Community Waste Collection Schedule and Missed Pickup Reporting System
- **University:** University of Vavuniya, Sri Lanka
- **Degree:** BICT Honours
- **Module:** TICT3153 – Software Engineering
- **GitHub Profile:** [https://github.com/jafarhaseena](https://github.com/jafarhaseena)
- **Target Repository:** `https://github.com/jafarhaseena/CleanNeighbour` *(create & push this repository to publish)*

---

## License

This project is released under the [MIT License](LICENSE).
