-- =====================================================================
-- CleanNeighbour — Supabase PostgreSQL Database Schema
-- Compatible with: Supabase PostgreSQL 15+ (Run in Supabase SQL Editor)
-- Project: A Web-Based Community Waste Collection Schedule and
--          Missed Pickup Reporting System (University of Vavuniya)
-- =====================================================================

-- Enable UUID or standard BIGSERIAL primary keys (using BIGSERIAL for clean PDO_PGSQL compatibility)

-- Reusable trigger function to automatically maintain updated_at columns
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- 1. USERS TABLE (Residents & Administrators)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id BIGSERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email VARCHAR(160) NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'resident' CHECK (role IN ('resident', 'admin')),
  area VARCHAR(100) NULL DEFAULT 'Pampaimadu',
  phone VARCHAR(30) NULL,
  account_status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active', 'Inactive', 'Suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_users_email UNIQUE (email)
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(account_status);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- 2. SCHEDULES TABLE (With strict duplicate prevention rule)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schedules (
  schedule_id BIGSERIAL PRIMARY KEY,
  area VARCHAR(100) NOT NULL,
  waste_type VARCHAR(40) NOT NULL CHECK (
    waste_type IN ('Organic Waste', 'Recyclable Waste', 'General Waste', 'Non-recyclable Waste')
  ),
  collection_day VARCHAR(15) NOT NULL CHECK (
    collection_day IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')
  ),
  collection_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  description TEXT NULL,
  created_by BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_schedule_time_window CHECK (end_time > start_time),
  CONSTRAINT uq_schedule_area_type_date UNIQUE (area, waste_type, collection_date),
  CONSTRAINT fk_schedules_created_by
    FOREIGN KEY (created_by) REFERENCES users(user_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_schedules_date ON schedules(collection_date);
CREATE INDEX IF NOT EXISTS idx_schedules_area_type ON schedules(area, waste_type);

DROP TRIGGER IF EXISTS trg_schedules_updated_at ON schedules;
CREATE TRIGGER trg_schedules_updated_at
  BEFORE UPDATE ON schedules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- 3. COMPLAINTS TABLE (Missed pickup reports)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaints (
  complaint_id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  area VARCHAR(100) NOT NULL,
  waste_type VARCHAR(40) NOT NULL CHECK (
    waste_type IN ('Organic Waste', 'Recyclable Waste', 'General Waste', 'Non-recyclable Waste')
  ),
  expected_collection_date DATE NULL,
  subject VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Resolved')),
  admin_comment TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_complaints_user
    FOREIGN KEY (user_id) REFERENCES users(user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_complaints_user_id ON complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON complaints(created_at DESC);

DROP TRIGGER IF EXISTS trg_complaints_updated_at ON complaints;
CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON complaints
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- 4. COMPLAINT UPDATES TABLE (Audit history / timeline)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_updates (
  update_id BIGSERIAL PRIMARY KEY,
  complaint_id BIGINT NOT NULL,
  admin_id BIGINT NULL,
  old_status VARCHAR(20) NULL CHECK (old_status IS NULL OR old_status IN ('Pending', 'In Progress', 'Resolved')),
  new_status VARCHAR(20) NOT NULL CHECK (new_status IN ('Pending', 'In Progress', 'Resolved')),
  admin_comment TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_complaint_updates_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_complaint_updates_admin
    FOREIGN KEY (admin_id) REFERENCES users(user_id)
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_complaint_updates_complaint ON complaint_updates(complaint_id, created_at ASC);

-- ---------------------------------------------------------------------
-- 5. NOTIFICATIONS TABLE (Reminders & complaint alerts)
--    dedupe_key guarantees duplicate reminders (24h & 7d) can NEVER repeat
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  notification_id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  complaint_id BIGINT NULL,
  schedule_id BIGINT NULL,
  notification_type VARCHAR(30) NOT NULL CHECK (
    notification_type IN ('reminder_24h', 'reminder_7d', 'complaint_submitted', 'status_update', 'new_complaint', 'resident_activity')
  ),
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  dedupe_key VARCHAR(160) NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_notifications_dedupe_key UNIQUE (dedupe_key),
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users(user_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notifications_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notifications_schedule
    FOREIGN KEY (schedule_id) REFERENCES schedules(schedule_id)
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC);

-- ---------------------------------------------------------------------
-- SECURITY NOTE:
-- Do NOT insert plaintext passwords in SQL.
-- After running this schema, generate a BCRYPT hash via PHP:
--   php -r "echo password_hash('YOUR_STRONG_ADMIN_PASSWORD', PASSWORD_BCRYPT) . PHP_EOL;"
-- Then insert your first Administrator account manually in the SQL Editor:
--
-- INSERT INTO users (full_name, email, password, role, area, account_status)
-- VALUES (
--   'Municipal Admin Officer',
--   'admin@cleanneighbour.lk',
--   '<PASTE_PHP_PASSWORD_HASH_OUTPUT_HERE>',
--   'admin',
--   'Town Centre',
--   'Active'
-- );
-- ---------------------------------------------------------------------
