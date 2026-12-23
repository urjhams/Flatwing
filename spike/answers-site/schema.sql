CREATE TABLE IF NOT EXISTS cards (
  code TEXT PRIMARY KEY,
  listing TEXT NOT NULL,
  answers TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  consent_time TEXT NOT NULL,
  expires TEXT NOT NULL,
  token_hash TEXT NOT NULL
);
