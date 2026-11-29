-- Archive is independent of the delivery/payment state. A deletion in progress
-- denies all client access and can only be retried by an administrator.
ALTER TABLE galleries ADD COLUMN archived_at INTEGER;
ALTER TABLE galleries ADD COLUMN deleting_at INTEGER;
ALTER TABLE galleries ADD COLUMN revoked_from TEXT;
CREATE INDEX IF NOT EXISTS galleries_archive ON galleries(archived_at,deleting_at,state);
