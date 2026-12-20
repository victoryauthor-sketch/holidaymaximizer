CREATE TABLE IF NOT EXISTS email_threads (
  token TEXT PRIMARY KEY,
  external_email TEXT NOT NULL,
  external_name TEXT NOT NULL DEFAULT '',
  site_email TEXT NOT NULL DEFAULT 'contact@holidaymaximizer.com',
  last_message_id TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_threads_external
  ON email_threads(external_email, site_email);
