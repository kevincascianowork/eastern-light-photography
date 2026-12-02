-- Separate from galleries: deletion must not cascade into delivery evidence.
CREATE TABLE IF NOT EXISTS delivery_audit (
 id TEXT PRIMARY KEY, gallery_id TEXT NOT NULL, project_id TEXT, client_email TEXT NOT NULL,
 kind TEXT NOT NULL, occurred_at INTEGER NOT NULL, request_id TEXT NOT NULL,
 payload TEXT NOT NULL, signature TEXT NOT NULL, UNIQUE(request_id,kind)
);
CREATE INDEX IF NOT EXISTS delivery_audit_gallery ON delivery_audit(gallery_id,occurred_at,id);
CREATE INDEX IF NOT EXISTS delivery_audit_project ON delivery_audit(project_id,occurred_at);
CREATE TRIGGER IF NOT EXISTS delivery_audit_no_update BEFORE UPDATE ON delivery_audit BEGIN SELECT RAISE(ABORT,'append-only delivery audit'); END;
CREATE TRIGGER IF NOT EXISTS delivery_audit_no_delete BEFORE DELETE ON delivery_audit BEGIN SELECT RAISE(ABORT,'append-only delivery audit'); END;
CREATE TABLE IF NOT EXISTS delivery_audit_sync (project_id TEXT PRIMARY KEY, synced_at INTEGER NOT NULL);
ALTER TABLE photos ADD COLUMN original_sha256 TEXT;
ALTER TABLE photos ADD COLUMN web_sha256 TEXT;
