CREATE UNIQUE INDEX IF NOT EXISTS admins_username_lower_unique
  ON admins (lower(username));
