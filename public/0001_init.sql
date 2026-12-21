PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT UNIQUE, phone TEXT UNIQUE, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('customer','mistry','admin')),
 full_name TEXT NOT NULL, phone_verified INTEGER NOT NULL DEFAULT 0,
 verification_status TEXT NOT NULL DEFAULT 'not_submitted',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS profiles (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 display_name TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', photo_url TEXT NOT NULL DEFAULT '',
 website_url TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT '',
 categories_json TEXT NOT NULL DEFAULT '[]', areas_json TEXT NOT NULL DEFAULT '[]',
 experience_years INTEGER NOT NULL DEFAULT 0, starting_price INTEGER, available INTEGER NOT NULL DEFAULT 1,
 portfolio_json TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS verification_settings (
 id INTEGER PRIMARY KEY CHECK(id=1), otp_enabled INTEGER NOT NULL DEFAULT 0,
 identity_enabled INTEGER NOT NULL DEFAULT 1, skill_enabled INTEGER NOT NULL DEFAULT 1,
 work_evidence_enabled INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO verification_settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS verification_submissions (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('identity','skill','work_evidence')),
 asset_public_id TEXT NOT NULL, asset_url TEXT NOT NULL DEFAULT '', resource_type TEXT NOT NULL DEFAULT 'image',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 admin_note TEXT NOT NULL DEFAULT '', reviewed_by TEXT, reviewed_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bookings (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES users(id), mistry_id TEXT NOT NULL REFERENCES users(id),
 service_title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '',
 preferred_date TEXT, status TEXT NOT NULL DEFAULT 'pending',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS booking_events (
 id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
 actor_id TEXT NOT NULL REFERENCES users(id), old_status TEXT, new_status TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reviews (
 id TEXT PRIMARY KEY, booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
 customer_id TEXT NOT NULL REFERENCES users(id), mistry_id TEXT NOT NULL REFERENCES users(id),
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role,created_at);
CREATE INDEX IF NOT EXISTS idx_profiles_available ON profiles(available);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON bookings(customer_id,created_at);
CREATE INDEX IF NOT EXISTS idx_bookings_mistry ON bookings(mistry_id,created_at);
CREATE INDEX IF NOT EXISTS idx_verification_queue ON verification_submissions(status,created_at);
CREATE TABLE IF NOT EXISTS phone_otps (
 phone TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
 verified_at INTEGER, attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
