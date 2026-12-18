-- PulseBoard D1 schema
-- Local:  npx wrangler d1 execute pulseboard-db --local --file=schema.sql
-- Remote: npx wrangler d1 execute pulseboard-db --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#4f8cff',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_habits_space ON habits(space);

CREATE TABLE IF NOT EXISTS checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(habit_id, day)
);
CREATE INDEX IF NOT EXISTS idx_checkins_habit_day ON checkins(habit_id, day);
