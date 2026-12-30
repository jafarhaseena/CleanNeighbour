# Testing Documentation & Checklist

This document records what has been **verified statically** and what remains **Not Tested** until you run the project against a live PHP 8+ server and Supabase PostgreSQL database.

## Automated / Static Checks Performed

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | All 27 HTML pages exist across public, resident, and admin folders | **Passed** | 8 public + 9 resident + 10 admin |
| 2 | `api-config.js` loaded before `demo-data.js` in all 27 HTML pages | **Passed** | Zero missing or misordered script tags |
| 3 | Relative `href`/`src` links and asset paths | **Passed** | 0 broken links |
| 4 | JavaScript syntax check (`node --check`) | **Passed** | All 5 JS files checked (`api-config.js`, `demo-data.js`, `main.js`, `resident.js`, `admin.js`) |
| 5 | Frontend credential/secret scan | **Passed** | No DB passwords, service keys, or PostgreSQL URIs in `frontend/` |
| 6 | Backend hardcoded secret / wildcard CORS scan | **Passed** | No hardcoded DB passwords or `Access-Control-Allow-Origin: *` |

## Runtime Integration Tests (Run on XAMPP / Live Hosting)

| ID | Test Case | Expected Result | Status |
|---|---|---|---|
| T-01 | Import `database/supabase-schema.sql` in Supabase | All 5 tables, triggers, indexes, and constraints created cleanly | **Not Tested** |
| T-02 | `GET /api/auth/csrf.php` | Returns `200` with `ok: true` and `csrf_token` | **Not Tested** |
| T-03 | Resident registration with valid data | Creates `resident` row with bcrypt hash & notifies admins | **Not Tested** |
| T-04 | Duplicate email registration | Returns `409 Conflict` | **Not Tested** |
| T-05 | Resident login on `admin-login.php` | Rejected with `403` | **Not Tested** |
| T-06 | Admin login with wrong password | Rejected with `401` | **Not Tested** |
| T-07 | Mutating API call without `X-CSRF-Token` | Rejected with `403` | **Not Tested** |
| T-08 | Add schedule with mismatched day and date | Rejected with `422` | **Not Tested** |
| T-09 | Add schedule with `end_time <= start_time` | Rejected with `422` | **Not Tested** |
| T-10 | Add duplicate schedule (same area, waste type, date) | Rejected with `409` | **Not Tested** |
| T-11 | Resident submits missed pickup complaint | Saves complaint + `complaint_updates` row + alerts resident & admins | **Not Tested** |
| T-12 | Resident requests another user's `complaint-details.php?id=...` | Denied (`404` / not exposed) | **Not Tested** |
| T-13 | Admin updates complaint status with comment | Updates complaint, logs timeline row, notifies resident | **Not Tested** |
| T-14 | Run `cron/generate-reminders.php` twice | Second run inserts `0` duplicate reminders; skips past dates | **Not Tested** |
| T-15 | Cross-domain Vercel ↔ PHP cookie persistence | Authenticated requests work across HTTPS origins | **Not Tested** |
| T-16 | Logout (`POST /api/auth/logout.php`) | Destroys session and expires `CN_SESSID` cookie | **Not Tested** |
