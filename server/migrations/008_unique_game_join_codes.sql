-- A join code must identify exactly one game.
CREATE UNIQUE INDEX IF NOT EXISTS idx_games_join_code ON games(join_code);
