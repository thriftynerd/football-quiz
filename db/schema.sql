-- Leaderboard database (Cloudflare D1). Run once: see README.
CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  token_hash TEXT NOT NULL UNIQUE,
  created INTEGER NOT NULL
);
-- One row per player, quiz and day. state holds each answer and when it was asked.
CREATE TABLE IF NOT EXISTS runs (
  player_id INTEGER NOT NULL REFERENCES players(id),
  quiz TEXT NOT NULL,
  day TEXT NOT NULL,
  state TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  finished INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0, -- 1 = the player took this day off the leaderboards
  updated INTEGER NOT NULL,
  PRIMARY KEY (player_id, quiz, day)
);
CREATE INDEX IF NOT EXISTS runs_board ON runs (quiz, day);
