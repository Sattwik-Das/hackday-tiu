-- AI token usage: per user (today and all time), per task and per call.
ALTER TABLE users ADD COLUMN usage_data TEXT;
ALTER TABLE tasks ADD COLUMN tokens INTEGER;
ALTER TABLE calls ADD COLUMN tokens INTEGER;
