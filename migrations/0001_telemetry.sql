-- HolidayMaximizer Anonymous Cookieless Telemetry Schema (Zero PII, Zero Personal Dates)
CREATE TABLE IF NOT EXISTS telemetry_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  route TEXT NOT NULL DEFAULT '/',
  country_selected TEXT NOT NULL DEFAULT '',
  visitor_country TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT 'desktop',
  lang TEXT NOT NULL DEFAULT 'en',
  event_type TEXT NOT NULL,
  slot TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_telemetry_events_date_type
  ON telemetry_events (event_date, event_type);

CREATE INDEX IF NOT EXISTS idx_telemetry_events_country
  ON telemetry_events (event_date, country_selected, event_type);

CREATE TABLE IF NOT EXISTS telemetry_daily (
  event_date TEXT NOT NULL,
  event_type TEXT NOT NULL,
  route TEXT NOT NULL DEFAULT '/',
  country_selected TEXT NOT NULL DEFAULT '',
  visitor_country TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT 'desktop',
  lang TEXT NOT NULL DEFAULT 'en',
  slot TEXT NOT NULL DEFAULT '',
  total_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (event_date, event_type, route, country_selected, visitor_country, device_type, lang, slot)
);

CREATE INDEX IF NOT EXISTS idx_telemetry_daily_date
  ON telemetry_daily (event_date, event_type);
