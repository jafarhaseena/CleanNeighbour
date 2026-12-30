# API Documentation

Base URL examples:
- **Local XAMPP:** `http://localhost/CleanNeighbour/backend/api`
- **Production:** `https://YOUR-PHP-BACKEND-DOMAIN/api`

All requests and responses use JSON (`Content-Type: application/json`). Authenticated endpoints rely on PHP session cookies (`credentials: 'include'`). All state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require the **`X-CSRF-Token`** header returned by `/auth/csrf.php` (or by login responses).

---

## 1. Authentication & Public Endpoints

| Method | Endpoint | Auth | Request Body / Query | Response Summary |
|---|---|---|---|---|
| `GET` | `/auth/csrf.php` | Public | — | `{ ok, csrf_token, user }` |
| `POST` | `/auth/register.php` | Public | `{ full_name, email, area, password, confirm_password }` | `201` creates a `resident` account (never `admin`), notifies admins |
| `POST` | `/auth/login.php` | Public | `{ email, password }` | `200` resident login, regenerates session, syncs reminders, returns `{ ok, csrf_token, user }` |
| `POST` | `/auth/admin-login.php` | Public | `{ email, password }` | `200` admin-only login (`role = 'admin'`) |
| `POST` | `/auth/logout.php` | Public/Auth | — | `200` destroys PHP session and expires cookie |
| `GET` | `/public/schedules.php` | Public | Optional filters (`q`, `area`, `waste_type`) | Returns non-sensitive upcoming schedules |

---

## 2. Resident Endpoints (`role = 'resident'`)

| Method | Endpoint | Description | Notes |
|---|---|---|---|
| `GET` | `/resident/dashboard.php` | KPIs, next collection, upcoming schedules, recent complaints & notifications | Requires resident session |
| `GET` | `/resident/schedules.php` | List/filter upcoming schedules | Supports search & filters |
| `GET` | `/resident/reminders.php` | Syncs and returns upcoming 24h and 7d reminders | Skips past dates (`collection_date >= CURRENT_DATE`) |
| `GET` | `/resident/complaints.php` | Lists logged-in resident's own complaints only | Query: `q`, `status`; includes status counts |
| `POST` | `/resident/complaints.php` | Submits missed pickup complaint | Body: `{ area, waste_type, expected_collection_date?, subject, description }`; notifies resident & active admins |
| `GET` | `/resident/complaint-details.php?id={id}` | Single complaint + timeline history | Strictly enforces `WHERE user_id = :uid` |
| `GET` | `/resident/notifications.php` | Lists resident's notifications | Ordered newest first |
| `POST`/`PATCH` | `/resident/notifications.php` | Marks one or all own notifications as read | Ownership enforced |
| `GET` | `/resident/profile.php` | Returns resident profile | Excludes password hash |
| `PUT`/`PATCH` | `/resident/profile.php` | Updates full name, phone, area | CSRF required |
| `POST` | `/resident/change-password.php` | Updates password | Verifies current password before hashing new password |

---

## 3. Administrator Endpoints (`role = 'admin'`)

| Method | Endpoint | Description | Notes |
|---|---|---|---|
| `GET` | `/admin/dashboard.php` | 6 KPIs, status chart counts, recent complaints, upcoming schedules & alerts | Admin only |
| `GET` | `/admin/schedules.php` | Lists schedules with `q`, `area`, `waste_type` filters | Admin only |
| `POST` | `/admin/schedules.php` | Creates schedule & syncs reminders | Validates area, waste type, weekday-to-date match, `end_time > start_time`, unique `(area, waste_type, collection_date)` |
| `PUT`/`PATCH` | `/admin/schedules.php` | Updates existing schedule (`schedule_id` required) | Same strict validation & duplicate check |
| `DELETE` | `/admin/schedules.php?id={id}` | Deletes schedule by `id` or JSON `schedule_id` | Returns `404` if not found |
| `GET` | `/admin/complaints.php` | Lists all resident complaints | Supports search & status filters |
| `GET` | `/admin/complaint-details.php?id={id}` | Returns complaint, resident summary & `complaint_updates` history | Admin only |
| `PUT`/`PATCH`/`POST` | `/admin/complaint-details.php` | Updates `{ complaint_id, status, admin_comment? }` | Writes `complaint_updates` audit log and notifies resident |
| `GET` | `/admin/residents.php` | Lists registered residents with `complaint_count` | Supports search |
| `GET` | `/admin/notifications.php` | Lists admin notifications | Admin only |
| `POST`/`PATCH` | `/admin/notifications.php` | Marks single or all admin notifications as read | CSRF required |
| `GET` | `/admin/profile.php` | Returns admin profile | Excludes password hash |
| `PUT`/`PATCH` | `/admin/profile.php` | Updates admin profile details | CSRF required |
| `POST` | `/admin/change-password.php` | Changes admin password | Verifies current password |

---

## 4. Scheduled Job Endpoint

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| `CLI` / `GET` / `POST` | `cron/generate-reminders.php` | CLI or `X-Cron-Secret` header | Generates duplicate-free 24h & 7d reminders for active residents |

---

## Allowed Enum Values

- **Areas:** `Pampaimadu`, `Kovilkulam`, `Town Centre`, `Vairavapuliyankulam`, `Thonikkal`, `Kandapuram`
- **Waste Types:** `Organic Waste`, `Recyclable Waste`, `General Waste`, `Non-recyclable Waste`
- **Days:** `Monday` through `Sunday`
- **Complaint Statuses:** `Pending`, `In Progress`, `Resolved`

---

## Common HTTP Status Codes

- `200` / `201`: Success / Created
- `400`: Malformed JSON or missing ID
- `401`: Not authenticated
- `403`: Wrong role or CSRF/Origin rejection
- `404`: Resource not found (or not owned by requester)
- `405`: HTTP method not allowed
- `409`: Duplicate email or duplicate schedule
- `422`: Validation error (`errors` array included)
- `500`: Server error (details logged server-side only)
