CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  phone TEXT, lang TEXT DEFAULT 'en-IN',
  emergency_name TEXT, emergency_email TEXT,
  google_data TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_phone ON users(phone);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  request TEXT NOT NULL, status TEXT NOT NULL,
  steps TEXT NOT NULL DEFAULT '[]',
  question TEXT, answers TEXT NOT NULL DEFAULT '[]',
  drafts TEXT NOT NULL DEFAULT '[]',
  summary TEXT, error TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  fact TEXT NOT NULL, created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL, due_at TEXT, called_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  direction TEXT NOT NULL, reason TEXT NOT NULL,
  phone TEXT NOT NULL, status TEXT NOT NULL,
  sarvam_attempt_id TEXT, sarvam_interaction_id TEXT,
  turns TEXT NOT NULL DEFAULT '[]',
  silences INTEGER NOT NULL DEFAULT 0,
  task_ids TEXT NOT NULL DEFAULT '[]',
  error TEXT, started_at TEXT NOT NULL,
  answered_at TEXT, ended_at TEXT, duration_sec INTEGER
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  direction TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_user ON tasks(user_id, created_at);
CREATE INDEX IF NOT EXISTS memories_user ON memories(user_id);
CREATE INDEX IF NOT EXISTS reminders_user ON reminders(user_id);
CREATE INDEX IF NOT EXISTS reminders_due ON reminders(due_at) WHERE called_at IS NULL;
CREATE INDEX IF NOT EXISTS calls_user ON calls(user_id, started_at);
CREATE INDEX IF NOT EXISTS calls_status ON calls(status, started_at);
CREATE INDEX IF NOT EXISTS calls_attempt ON calls(sarvam_attempt_id);
CREATE UNIQUE INDEX IF NOT EXISTS calls_interaction ON calls(sarvam_interaction_id);
CREATE INDEX IF NOT EXISTS messages_user ON messages(user_id, created_at);
