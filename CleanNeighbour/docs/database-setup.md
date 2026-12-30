# Supabase PostgreSQL Database Setup

CleanNeighbour uses **Supabase PostgreSQL** via PHP **`PDO_PGSQL`** over SSL (`sslmode=require`). It does **not** use MySQL or Supabase JS authentication.

## 1. Create a Supabase Project

1. Sign in at [https://supabase.com](https://supabase.com) and create a new project.
2. Save the database password securely (do **not** put it in frontend files or GitHub).
3. Wait until the project finishes provisioning.

## 2. Import the Schema

1. In your Supabase Dashboard, open **SQL Editor → New Query**.
2. Open `database/supabase-schema.sql` from this repository.
3. Copy the entire SQL file, paste it into the Supabase SQL Editor, and click **Run**.

This creates:

- Function: `set_updated_at()`
- Tables: `users`, `schedules`, `complaints`, `complaint_updates`, `notifications`
- Triggers: `trg_users_updated_at`, `trg_schedules_updated_at`, `trg_complaints_updated_at`
- Constraints: foreign keys, `CHECK` constraints (`role`, `waste_type`, `collection_day`, `status`, `end_time > start_time`), unique email (`uq_users_email`), unique schedule (`uq_schedule_area_type_date`), and unique reminder key (`uq_notifications_dedupe_key`)
- Performance indexes on frequently queried columns

## 3. Retrieve Your Connection Details

1. Go to **Project Settings → Database** in Supabase.
2. If your PHP host (or XAMPP network) only supports IPv4, copy the **Session Pooler** connection details rather than the direct IPv6 host.
3. Place the host, port, database name, user, and password into `backend/.env` (or your PHP host's environment variable dashboard) with `SUPABASE_DB_SSLMODE=require`.

## 4. Create the First Administrator Account

Public registration (`api/auth/register.php`) strictly creates `resident` accounts only. Create the first administrator account manually with a bcrypt hash:

1. Generate a hash locally with PHP:
   ```bash
   php -r "echo password_hash('YOUR_STRONG_ADMIN_PASSWORD', PASSWORD_BCRYPT) . PHP_EOL;"
   ```
2. Run this in the Supabase SQL Editor, replacing `<PASTE_HASH_HERE>` with the output:
   ```sql
   INSERT INTO users (full_name, email, password, role, area, account_status)
   VALUES (
     'Municipal Admin Officer',
     'admin@cleanneighbour.lk',
     '<PASTE_HASH_HERE>',
     'admin',
     'Town Centre',
     'Active'
   );
   ```

## 5. Future Migrations

Keep incremental schema changes inside `database/migrations/` (for example, `002_add_complaint_photos.sql`). Never modify historical migration scripts that have already been applied to production.
