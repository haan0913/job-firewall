-- Job Firewall initial backend storage scaffold.
-- No secrets or production identifiers belong in migrations.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  auth_provider TEXT NOT NULL DEFAULT 'dev_header',
  provider_subject TEXT,
  email TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_subject
  ON users (auth_provider, provider_subject)
  WHERE provider_subject IS NOT NULL;

CREATE TABLE IF NOT EXISTS scan_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  url TEXT NOT NULL,
  verdict_cache_key TEXT,
  cache_status TEXT NOT NULL CHECK (cache_status IN ('hit', 'miss', 'bypass', 'unavailable')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scan_events_user_created_at
  ON scan_events (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_scan_events_content_hash
  ON scan_events (content_hash);

CREATE TABLE IF NOT EXISTS quota_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  quota_date TEXT NOT NULL,
  scans_used INTEGER NOT NULL DEFAULT 0 CHECK (scans_used >= 0),
  scan_limit INTEGER NOT NULL CHECK (scan_limit >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (user_id, quota_date)
);

CREATE INDEX IF NOT EXISTS idx_quota_ledger_user_date
  ON quota_ledger (user_id, quota_date);

CREATE TABLE IF NOT EXISTS verdict_cache_index (
  content_hash TEXT PRIMARY KEY,
  cache_key TEXT NOT NULL UNIQUE,
  schema_version TEXT NOT NULL,
  verdict TEXT NOT NULL,
  bullshit_score INTEGER NOT NULL CHECK (bullshit_score BETWEEN 0 AND 100),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_verdict_cache_index_expires_at
  ON verdict_cache_index (expires_at);
