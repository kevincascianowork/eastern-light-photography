CREATE TABLE IF NOT EXISTS galleries (
 id TEXT PRIMARY KEY, project_id TEXT UNIQUE, client_email TEXT NOT NULL,
 client_name TEXT NOT NULL, title TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0 CHECK(test IN (0,1)),
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','ready','released','revoked')),
 created_at INTEGER NOT NULL, released_at INTEGER, expires_at INTEGER, verified_at INTEGER,
 notified_at INTEGER, reminder_at INTEGER, synced_at INTEGER, checked_at INTEGER, delivered_synced_at INTEGER, note TEXT NOT NULL DEFAULT '',
 CHECK((test=1 AND project_id IS NULL) OR (test=0 AND project_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS galleries_client ON galleries(client_email, state);
CREATE INDEX IF NOT EXISTS galleries_jobs ON galleries(state,verified_at);
CREATE TABLE IF NOT EXISTS photos (
 id TEXT PRIMARY KEY, gallery_id TEXT NOT NULL REFERENCES galleries(id),
 filename TEXT NOT NULL, original_key TEXT NOT NULL UNIQUE, web_key TEXT NOT NULL UNIQUE,
 original_size INTEGER NOT NULL, web_size INTEGER NOT NULL,
 original_crc INTEGER NOT NULL, web_crc INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS photos_gallery ON photos(gallery_id,created_at);
CREATE TABLE IF NOT EXISTS challenges (
 id TEXT PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL, digest TEXT NOT NULL,
 expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS challenges_expiry ON challenges(expires_at);
CREATE TABLE IF NOT EXISTS sessions (
 digest TEXT PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS favorites (
 gallery_id TEXT NOT NULL REFERENCES galleries(id), photo_id TEXT NOT NULL REFERENCES photos(id),
 client_email TEXT NOT NULL, PRIMARY KEY(gallery_id,photo_id,client_email)
);

CREATE TABLE IF NOT EXISTS auth_limits (key TEXT NOT NULL, window INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(key,window));
