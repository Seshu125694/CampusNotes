-- CampusNotes PostgreSQL Database Schema (Advanced Persistent Storage)
-- Compatible with PostgreSQL 14+ / Render Postgres / Supabase / Neon / AWS RDS

CREATE TABLE IF NOT EXISTS departments (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS semesters (
  id SERIAL PRIMARY KEY,
  number INTEGER NOT NULL UNIQUE,
  label VARCHAR(50) NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  semester_id INTEGER NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  credits INTEGER DEFAULT 4
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  roll_number VARCHAR(40) UNIQUE,
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  semester_id INTEGER REFERENCES semesters(id) ON DELETE SET NULL,
  bio TEXT,
  avatar_color VARCHAR(20) DEFAULT '#2563EB',
  is_active INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(30) DEFAULT 'moderator',
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notes (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  semester_id INTEGER NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  unit_number INTEGER DEFAULT 1,
  file_name VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(10) NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  storage_provider VARCHAR(20) DEFAULT 'local',
  storage_key VARCHAR(500) NOT NULL,
  file_hash VARCHAR(64),
  status VARCHAR(20) DEFAULT 'pending',
  rejection_reason VARCHAR(255),
  download_count INTEGER DEFAULT 0,
  tags VARCHAR(255),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(tags, ''))
  ) STORED,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS downloads (
  id SERIAL PRIMARY KEY,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  downloaded_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  ip_address VARCHAR(45)
);

CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (note_id, student_id)
);

CREATE TABLE IF NOT EXISTS bookmarks (
  id SERIAL PRIMARY KEY,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (note_id, student_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(30) DEFAULT 'system',
  is_read INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  reason VARCHAR(120) NOT NULL,
  details TEXT,
  status VARCHAR(20) DEFAULT 'open',
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS note_discussions (
  id SERIAL PRIMARY KEY,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  parent_id INTEGER REFERENCES note_discussions(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  upvotes INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS discussion_upvotes (
  id SERIAL PRIMARY KEY,
  discussion_id INTEGER NOT NULL REFERENCES note_discussions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  UNIQUE (discussion_id, student_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_email VARCHAR(160),
  actor_role VARCHAR(40),
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(40),
  target_id INTEGER,
  details TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address VARCHAR(45),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS note_requests (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  details TEXT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'open',
  fulfilled_note_id INTEGER REFERENCES notes(id) ON DELETE SET NULL,
  upvotes INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS request_upvotes (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES note_requests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  UNIQUE (request_id, student_id)
);

CREATE TABLE IF NOT EXISTS study_collections (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  color VARCHAR(30) DEFAULT 'indigo',
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS collection_notes (
  id SERIAL PRIMARY KEY,
  collection_id INTEGER NOT NULL REFERENCES study_collections(id) ON DELETE CASCADE,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (collection_id, note_id)
);

CREATE TABLE IF NOT EXISTS exam_schedules (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_code VARCHAR(30),
  title VARCHAR(160) NOT NULL,
  exam_date VARCHAR(20) NOT NULL,
  is_completed INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS security_passes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  user_role VARCHAR(40) NOT NULL,
  pin_hash VARCHAR(255) NOT NULL,
  biometric_enabled INTEGER DEFAULT 0,
  platform_label VARCHAR(80),
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, user_role)
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  user_role VARCHAR(40) NOT NULL,
  plan_code VARCHAR(30) NOT NULL DEFAULT 'free',
  billing_cycle VARCHAR(20) NOT NULL DEFAULT 'monthly',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  price_inr INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, user_role)
);

CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  email VARCHAR(160) NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at BIGINT NOT NULL,
  used INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payment_orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  user_role VARCHAR(40) NOT NULL,
  guest_email VARCHAR(160),
  registration_token VARCHAR(120),
  registration_used INTEGER NOT NULL DEFAULT 0,
  plan_code VARCHAR(30) NOT NULL,
  billing_cycle VARCHAR(20) NOT NULL,
  amount_inr INTEGER NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  provider VARCHAR(30) NOT NULL DEFAULT 'razorpay',
  mode VARCHAR(20) NOT NULL DEFAULT 'live',
  razorpay_order_id VARCHAR(120) NOT NULL UNIQUE,
  razorpay_payment_id VARCHAR(120),
  razorpay_signature VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'created',
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS account_standing (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  reward_points INTEGER NOT NULL DEFAULT 0,
  penalty_points INTEGER NOT NULL DEFAULT 0,
  warnings_count INTEGER NOT NULL DEFAULT 0,
  blocked_until BIGINT,
  maintenance_mode INTEGER NOT NULL DEFAULT 0,
  last_reason TEXT,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS account_events (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  event_type VARCHAR(30) NOT NULL,
  points_delta INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  created_by VARCHAR(160),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Safe schema evolution for pre-existing PostgreSQL tables (MUST run BEFORE indexes!)
ALTER TABLE notes ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE notes ADD COLUMN IF NOT EXISTS search_vector tsvector GENERATED ALWAYS AS (
  to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(tags, ''))
) STORED;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS guest_email VARCHAR(160);
ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS registration_token VARCHAR(120);
ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS registration_used INTEGER NOT NULL DEFAULT 0;

-- Performance, Partial, Lower-Case Email, JSONB & Full-Text Search Indexes
CREATE INDEX IF NOT EXISTS idx_students_email ON students(email);
CREATE INDEX IF NOT EXISTS idx_students_email_lower ON students(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_admins_email_lower ON admins(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_students_roll_upper ON students(UPPER(roll_number)) WHERE roll_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notes_file_hash ON notes(file_hash) WHERE file_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notes_status ON notes(status);
CREATE INDEX IF NOT EXISTS idx_notes_subject ON notes(subject_id);
CREATE INDEX IF NOT EXISTS idx_notes_approved_created ON notes(created_at DESC) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS idx_notes_dept_sem_subj ON notes(department_id, semester_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_notes_search_gin ON notes USING GIN(search_vector);
CREATE INDEX IF NOT EXISTS idx_notes_metadata_gin ON notes USING GIN(metadata);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_metadata_gin ON audit_logs USING GIN(metadata);
CREATE INDEX IF NOT EXISTS idx_discussions_note_id ON note_discussions(note_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_student ON bookmarks(student_id);
CREATE INDEX IF NOT EXISTS idx_password_resets_email ON password_resets(email);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, user_role);
CREATE INDEX IF NOT EXISTS idx_account_events_student ON account_events(student_id, created_at DESC);

-- Auto-updating updated_at PL/pgSQL Trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_notes_updated_at ON notes;
CREATE TRIGGER trg_notes_updated_at
  BEFORE UPDATE ON notes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_security_passes_updated_at ON security_passes;
CREATE TRIGGER trg_security_passes_updated_at
  BEFORE UPDATE ON security_passes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_user_subscriptions_updated_at ON user_subscriptions;
CREATE TRIGGER trg_user_subscriptions_updated_at
  BEFORE UPDATE ON user_subscriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Advanced Analytics Views
CREATE OR REPLACE VIEW v_platform_summary AS
SELECT
  (SELECT COUNT(*) FROM students WHERE is_active = 1) AS active_students,
  (SELECT COUNT(*) FROM notes WHERE status = 'approved') AS approved_notes,
  (SELECT COUNT(*) FROM notes WHERE status = 'pending') AS pending_notes,
  (SELECT COALESCE(SUM(download_count), 0) FROM notes) AS total_downloads,
  (SELECT COUNT(*) FROM user_subscriptions WHERE plan_code <> 'free' AND status = 'active') AS paid_subscriptions,
  (SELECT COUNT(*) FROM note_requests WHERE status = 'open') AS open_requests;

CREATE OR REPLACE VIEW v_top_contributors AS
SELECT
  s.id AS student_id,
  s.full_name,
  s.avatar_color,
  d.code AS department_code,
  COUNT(n.id) AS uploads_count,
  COALESCE(SUM(n.download_count), 0) AS total_downloads,
  COALESCE((SELECT plan_code FROM user_subscriptions us WHERE us.user_id = s.id AND us.user_role = 'student' LIMIT 1), 'free') AS plan_code
FROM students s
LEFT JOIN departments d ON d.id = s.department_id
LEFT JOIN notes n ON n.student_id = s.id AND n.status = 'approved'
GROUP BY s.id, s.full_name, s.avatar_color, d.code
ORDER BY total_downloads DESC, uploads_count DESC;
