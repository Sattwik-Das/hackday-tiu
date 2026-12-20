-- GitHub integration: the user's linked repository, and coding jobs handed to a coding agent.
ALTER TABLE users ADD COLUMN github_data TEXT;
ALTER TABLE tasks ADD COLUMN code_job TEXT;
