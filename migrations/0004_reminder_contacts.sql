-- Reminders that phone someone else (e.g. a parent's medicine), and daily repeats.
ALTER TABLE reminders ADD COLUMN call_phone TEXT;
ALTER TABLE reminders ADD COLUMN call_name TEXT;
ALTER TABLE reminders ADD COLUMN repeat TEXT;
ALTER TABLE reminders ADD COLUMN last_called_at TEXT;
