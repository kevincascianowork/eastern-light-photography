CREATE TABLE IF NOT EXISTS studio_mail (
  direction TEXT NOT NULL CHECK(direction IN ('in','out')),
  id TEXT NOT NULL,
  account TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  starred INTEGER NOT NULL DEFAULT 0,
  folder TEXT NOT NULL DEFAULT 'inbox' CHECK(folder IN ('inbox','archive','trash','spam')),
  labels TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY(direction,id,account)
);
CREATE INDEX IF NOT EXISTS studio_mail_account_folder ON studio_mail(account,folder,created_at DESC);
CREATE TABLE IF NOT EXISTS studio_mail_drafts (
  id TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','sending','sent')),
  provider_id TEXT
);
