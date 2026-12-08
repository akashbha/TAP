CREATE TABLE IF NOT EXISTS lab_equipment (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES batches(id),
  label TEXT NOT NULL COLLATE NOCASE,
  created_day TEXT NOT NULL,
  UNIQUE(batch_id,label)
);
CREATE TABLE IF NOT EXISTS lab_daily_usage (
  equipment_id TEXT NOT NULL REFERENCES lab_equipment(id),
  day TEXT NOT NULL,
  available_minutes INTEGER NOT NULL CHECK(available_minutes BETWEEN 0 AND 1440),
  used_minutes INTEGER NOT NULL CHECK(used_minutes BETWEEN 0 AND available_minutes),
  updated_by TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY(equipment_id,day)
);
CREATE TABLE IF NOT EXISTS lab_faculty_training (
  equipment_id TEXT NOT NULL REFERENCES lab_equipment(id),
  trainer_id TEXT NOT NULL REFERENCES users(id),
  evidence TEXT NOT NULL,
  trained_on TEXT NOT NULL,
  recorded_by TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY(equipment_id,trainer_id)
);
