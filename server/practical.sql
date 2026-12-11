CREATE TABLE IF NOT EXISTS practical_labs (
  batch_id TEXT PRIMARY KEY REFERENCES batches(id),
  enabled_by TEXT NOT NULL REFERENCES users(id),
  enabled_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS practical_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  batch_id TEXT NOT NULL REFERENCES practical_labs(batch_id),
  variant_id TEXT NOT NULL,
  rubric_version TEXT NOT NULL,
  scenario_json TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  completed_at INTEGER,
  score INTEGER CHECK (score BETWEEN 0 AND 100),
  previous_run_id TEXT REFERENCES practical_runs(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS practical_active
  ON practical_runs(user_id, batch_id) WHERE completed_at IS NULL;
CREATE INDEX IF NOT EXISTS practical_history
  ON practical_runs(batch_id, user_id, started_at);
CREATE TABLE IF NOT EXISTS practical_events (
  run_id TEXT NOT NULL REFERENCES practical_runs(id),
  sequence INTEGER NOT NULL,
  step_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('hint','decision')),
  choice_key TEXT,
  correct INTEGER CHECK (correct IN (0,1)),
  recorded_at INTEGER NOT NULL,
  PRIMARY KEY (run_id, sequence),
  UNIQUE (run_id, step_key, kind)
);
CREATE TABLE IF NOT EXISTS practical_reviews (
  run_id TEXT PRIMARY KEY REFERENCES practical_runs(id),
  reviewer_id TEXT NOT NULL REFERENCES users(id),
  disposition TEXT NOT NULL CHECK (disposition IN ('approved','practice')),
  note TEXT NOT NULL,
  reviewed_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS spatial_runs (
 id TEXT PRIMARY KEY, batch TEXT NOT NULL REFERENCES batches(id), learner TEXT NOT NULL REFERENCES users(id),
 variant INTEGER NOT NULL, started INTEGER NOT NULL, hinted INTEGER NOT NULL DEFAULT 0,
 marks TEXT, finished INTEGER, feedback TEXT, reviewer TEXT REFERENCES users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS spatial_active ON spatial_runs(batch,learner) WHERE finished IS NULL;
CREATE TABLE IF NOT EXISTS video_coverage(user_id TEXT,lesson_id TEXT,source TEXT,duration REAL,ranges TEXT,PRIMARY KEY(user_id,lesson_id));
CREATE TABLE IF NOT EXISTS certificates(code TEXT PRIMARY KEY,learner TEXT,course TEXT,trainer TEXT,title TEXT,holder TEXT,issued TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(learner,course));
CREATE TABLE IF NOT EXISTS board_settings(batch TEXT PRIMARY KEY,enabled INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS push_keys(id INTEGER PRIMARY KEY,public TEXT,private TEXT);
CREATE TABLE IF NOT EXISTS push_devices(endpoint TEXT PRIMARY KEY,user_id TEXT,subscription TEXT);
CREATE TABLE IF NOT EXISTS message_pins(message_id INTEGER PRIMARY KEY REFERENCES messages(id),pinned_by TEXT,at INTEGER);
CREATE TABLE IF NOT EXISTS spatial_awards(code TEXT PRIMARY KEY, batch TEXT, learner TEXT, holder TEXT, title TEXT, trainer TEXT, issued TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(batch,learner));

CREATE TABLE IF NOT EXISTS spatial_observations (
 run_id TEXT NOT NULL REFERENCES spatial_runs(id),
 kind TEXT NOT NULL CHECK(kind IN ('inspection','lesson')),
 layer INTEGER,
 decision TEXT,
 recorded INTEGER NOT NULL,
 PRIMARY KEY(run_id,kind)
);

CREATE TABLE IF NOT EXISTS spatial_retention (run_id TEXT PRIMARY KEY REFERENCES spatial_runs(id), baseline_id TEXT NOT NULL REFERENCES spatial_runs(id));
