PRAGMA foreign_keys = ON;

-- Kullanıcılar: tek tabloda roller (bir kullanıcı birden fazla role sahip olabilir)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  affiliation TEXT DEFAULT '',
  orcid TEXT DEFAULT '',
  expertise TEXT DEFAULT '',          -- hakem uzmanlık alanları (virgülle)
  bio TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  reviewer_requested INTEGER NOT NULL DEFAULT 0,  -- hakemlik talebi, admin onayı bekliyor
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('author','reviewer','editor','admin')),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

-- Sayı / Cilt (Issue)
CREATE TABLE IF NOT EXISTS issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  volume INTEGER NOT NULL,
  number INTEGER NOT NULL,
  year INTEGER NOT NULL,
  title TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','published')),
  published_at TEXT,
  UNIQUE (volume, number)
);

-- Makale durum makinesi: submitted -> editor_review -> reviewer_assigned -> under_review
--   -> revision | accepted | rejected ; revision -> submitted(editor_review) ; accepted -> published
CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  abstract TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  category_id INTEGER REFERENCES categories(id),
  target_issue_id INTEGER REFERENCES issues(id),   -- yazarın tercih ettiği sayı
  issue_id INTEGER REFERENCES issues(id),          -- yayınlandığı sayı
  author_id INTEGER NOT NULL REFERENCES users(id),
  editor_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','editor_review','reviewer_assigned','under_review','revision','accepted','rejected','published')),
  version INTEGER NOT NULL DEFAULT 1,
  body_text TEXT DEFAULT '',
  file_name TEXT,
  file_path TEXT,
  doi TEXT,
  zenodo_id TEXT,
  zenodo_url TEXT,
  decision_note TEXT DEFAULT '',
  pages TEXT DEFAULT '',
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_at TEXT
);

-- Durum geçmişi (audit)
CREATE TABLE IF NOT EXISTS article_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_id INTEGER REFERENCES users(id),
  note TEXT DEFAULT '',               -- yazar da görür: hakem kimliği YAZILMAZ
  internal_note TEXT DEFAULT '',      -- yalnızca editör görür
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Her gönderim/revizyonun değişmez kopyası
CREATE TABLE IF NOT EXISTS article_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  abstract TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  body_text TEXT DEFAULT '',
  file_name TEXT,
  file_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (article_id, version)
);

-- Hakem ataması + değerlendirme
CREATE TABLE IF NOT EXISTS review_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  reviewer_id INTEGER NOT NULL REFERENCES users(id),
  round INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited','accepted','declined','completed')),
  invited_at TEXT NOT NULL DEFAULT (datetime('now')),
  responded_at TEXT,
  due_date TEXT,
  score INTEGER,                       -- 1-10
  recommendation TEXT CHECK (recommendation IN ('accept','minor_revision','major_revision','reject')),
  comments_to_author TEXT DEFAULT '',
  comments_to_editor TEXT DEFAULT '',
  completed_at TEXT,
  reminded_at TEXT,                    -- yanıtsız davet için ikinci mail
  expired_at TEXT,                     -- süresi dolan davet: status 'declined' olur, bu alan dolar
  file_name TEXT,                      -- hakemin eklediği dosya
  file_path TEXT,
  UNIQUE (article_id, reviewer_id, round)
);

-- Genel Admin: statik sayfalar / duyurular / künye
CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('page','announcement','masthead')),
  content TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  in_menu INTEGER NOT NULL DEFAULT 0,    -- üst menüde göster
  menu_order INTEGER NOT NULL DEFAULT 0,
  menu_group TEXT NOT NULL DEFAULT '',   -- aynı gruptakiler açılır menüde toplanır
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mail_templates (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  auto INTEGER NOT NULL DEFAULT 1,     -- ilgili adımda kendiliğinden gönder
  custom INTEGER NOT NULL DEFAULT 0    -- yöneticinin eklediği, editörün elle gönderdiği şablon
);

-- Giden mail kutusu
CREATE TABLE IF NOT EXISTS mail_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  template_key TEXT,
  status TEXT NOT NULL DEFAULT 'simulated',
  tries INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Anahtar/değer sistem ayarları (SMTP, Crossref, Zenodo ...)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

-- DOI / Zenodo işlem günlüğü
CREATE TABLE IF NOT EXISTS integration_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL CHECK (provider IN ('crossref','zenodo')),
  article_id INTEGER REFERENCES articles(id) ON DELETE SET NULL,
  mode TEXT NOT NULL,
  request_payload TEXT,
  response_payload TEXT,
  ok INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status);
CREATE INDEX IF NOT EXISTS idx_articles_author ON articles(author_id);
CREATE INDEX IF NOT EXISTS idx_assign_reviewer ON review_assignments(reviewer_id);
