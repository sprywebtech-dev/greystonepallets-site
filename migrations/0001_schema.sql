-- Greystone Pallets: everything the client edits in /admin, plus subscribers, newsletters, form leads and job applications.
-- published_at is US Central time ('YYYY-MM-DD HH:MM:SS'); other text dates are UTC; *_epoch and created_at in leads/applications: seconds.

CREATE TABLE media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,            -- R2 key without the "-<width>.webp" ending
  alt TEXT NOT NULL DEFAULT '',
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  widths TEXT NOT NULL,                -- JSON array of stored widths, e.g. [480,960,1600]
  filename TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Files offered for download or played on the site (data sheets, certificates, recordings, videos), served from /files/<key>
CREATE TABLE files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,            -- R2 key without the "files/" prefix
  name TEXT NOT NULL,                  -- file name as uploaded
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE pallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at TEXT NOT NULL DEFAULT (datetime('now')),  -- newest first in the lists
  category TEXT NOT NULL,                                -- slug from CATEGORIES in src/data/site.ts
  image_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  gallery TEXT NOT NULL DEFAULT '[]',                    -- JSON array of media ids, shown under the viewer
  spin TEXT NOT NULL DEFAULT '',                         -- folder in public/spins/ with the 360 view
  data_sheet TEXT NOT NULL DEFAULT '',                   -- /files/... or https://...
  versions TEXT NOT NULL DEFAULT '[]',                   -- JSON array, see src/lib/pallets.ts
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX pallets_status_date ON pallets(status, published_at DESC);

CREATE TABLE press_releases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  content TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  -- '' = subscribers never emailed; 'sending'/'sent' = done (never emailed twice); 'failed' = can be retried
  notify_state TEXT NOT NULL DEFAULT '',
  notify_campaign_id INTEGER,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX press_status_date ON press_releases(status, published_at DESC);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;

CREATE TABLE subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  first_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed')),
  token_hash TEXT,                                 -- SHA-256 of the confirmation link's token
  source TEXT NOT NULL DEFAULT '',
  synced INTEGER NOT NULL DEFAULT 0,               -- 1 = on the Brevo list
  ip TEXT NOT NULL DEFAULT '',
  created_epoch INTEGER NOT NULL DEFAULT (unixepoch()),
  confirmed_at TEXT
);

CREATE TABLE newsletters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT NOT NULL,
  preview_text TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sending','scheduled','sent')),
  campaign_id INTEGER,
  scheduled_at TEXT,
  sent_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,                     -- epoch seconds
  form_name TEXT NOT NULL,
  name TEXT, email TEXT NOT NULL, phone TEXT,
  fields_json TEXT NOT NULL,                       -- every submitted field, label -> value, as emailed
  page_url TEXT, ip TEXT,
  email_sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX leads_ip ON leads(ip, created_at);

-- Job applications: personal details, so they are not emailed and are deleted after 90 days
CREATE TABLE applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  position TEXT NOT NULL,
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
  fields_json TEXT NOT NULL,                       -- JSON array of [group, label, answer]
  ip TEXT,
  email_sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX applications_ip ON applications(ip, created_at);

CREATE TABLE admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,                     -- pbkdf2-sha256$iterations$salt$hash
  reset_hash TEXT, reset_expires INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE admin_attempts (bucket TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX admin_attempts_bucket ON admin_attempts(bucket, at);
