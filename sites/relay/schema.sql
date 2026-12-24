-- The relay's limit: a salt per day, and calls counted per salted hash of the caller's address.
-- Nothing else is stored. Old days are deleted with the first call of a new one.
CREATE TABLE IF NOT EXISTS salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hits (
  day TEXT NOT NULL,
  who TEXT NOT NULL,             -- SHA-256 of the day's salt and the address
  n INTEGER NOT NULL,
  PRIMARY KEY (day, who)
);
