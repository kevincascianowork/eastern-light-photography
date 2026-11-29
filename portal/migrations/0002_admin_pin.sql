-- Owner PIN setup is gated by a recent email-code session.
ALTER TABLE sessions ADD COLUMN email_verified_at INTEGER;
ALTER TABLE sessions ADD COLUMN pin_version TEXT;
CREATE TABLE IF NOT EXISTS admin_pin (
 email TEXT PRIMARY KEY, salt TEXT NOT NULL, digest TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS trusted_admin_devices (
 digest TEXT PRIMARY KEY, email TEXT NOT NULL, pin_version TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS trusted_admin_devices_expiry ON trusted_admin_devices(expires_at);
