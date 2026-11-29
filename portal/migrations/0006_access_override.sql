-- Persistent per-gallery admin access override, independent of financial records.
ALTER TABLE galleries ADD COLUMN access_override TEXT NOT NULL DEFAULT 'automatic' CHECK(access_override IN ('automatic','hold','release'));
ALTER TABLE galleries ADD COLUMN access_override_at INTEGER;
ALTER TABLE galleries ADD COLUMN access_override_by TEXT;
ALTER TABLE galleries ADD COLUMN access_override_reason TEXT;
