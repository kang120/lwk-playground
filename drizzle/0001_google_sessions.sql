CREATE TABLE google_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX google_sessions_expiration ON google_sessions (expires_at);
