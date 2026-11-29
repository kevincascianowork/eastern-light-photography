CREATE TABLE IF NOT EXISTS discount_codes (
 code TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('fixed','percent')), value INTEGER NOT NULL CHECK(value>0),
 service TEXT, expires_on TEXT, max_uses INTEGER NOT NULL DEFAULT 0 CHECK(max_uses>=0), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS discount_redemptions (
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL, client_email TEXT NOT NULL, client_name TEXT NOT NULL, project_title TEXT NOT NULL,
 code TEXT NOT NULL REFERENCES discount_codes(code), kind TEXT NOT NULL, value INTEGER NOT NULL, service TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','applying','applied','voiding','void')),
 created_at INTEGER NOT NULL, synced_at INTEGER, sync_started_at INTEGER, gross_cents INTEGER, discount_cents INTEGER, net_cents INTEGER, applied_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS discount_unique_project ON discount_redemptions(project_id) WHERE state!='void';
CREATE UNIQUE INDEX IF NOT EXISTS discount_unique_client ON discount_redemptions(code,client_email) WHERE state!='void';
CREATE INDEX IF NOT EXISTS discount_code_uses ON discount_redemptions(code,state);
