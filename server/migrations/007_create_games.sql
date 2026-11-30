-- Migration: persist games and their participating players.
CREATE TABLE IF NOT EXISTS games (
  id         INTEGER PRIMARY KEY,
  join_code  TEXT NOT NULL CHECK (join_code ~ '^[A-Za-z0-9]+$'),
  winner_id  TEXT REFERENCES players(id) ON DELETE SET NULL,
  start_at   TIMESTAMPTZ,
  end_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS game_players (
  game_id    INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  player_id  TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_game_players_player_id ON game_players(player_id);
