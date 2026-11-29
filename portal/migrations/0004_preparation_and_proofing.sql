CREATE TABLE IF NOT EXISTS preparation_mail (
 project_id TEXT PRIMARY KEY, claimed_at INTEGER NOT NULL, sent_at INTEGER,
 client_email TEXT NOT NULL, payload TEXT NOT NULL
);
ALTER TABLE galleries ADD COLUMN proof_state TEXT NOT NULL DEFAULT 'off' CHECK(proof_state IN ('off','open','submitted'));
ALTER TABLE galleries ADD COLUMN proof_limit INTEGER NOT NULL DEFAULT 0;
ALTER TABLE galleries ADD COLUMN proof_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE galleries ADD COLUMN proof_opened_at INTEGER;
ALTER TABLE galleries ADD COLUMN proof_verified_at INTEGER;
ALTER TABLE galleries ADD COLUMN proof_notified_at INTEGER;
ALTER TABLE galleries ADD COLUMN proof_submitted_at INTEGER;
ALTER TABLE galleries ADD COLUMN proof_selections TEXT NOT NULL DEFAULT '[]';
ALTER TABLE galleries ADD COLUMN proof_synced_at INTEGER;
ALTER TABLE galleries ADD COLUMN proof_admin_notified_at INTEGER;
CREATE TABLE IF NOT EXISTS proof_photos (
 id TEXT PRIMARY KEY, gallery_id TEXT NOT NULL REFERENCES galleries(id),
 filename TEXT NOT NULL, proof_key TEXT NOT NULL UNIQUE,
 size INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS proof_gallery ON proof_photos(gallery_id,created_at);
