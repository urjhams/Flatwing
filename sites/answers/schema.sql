-- Answer cards. Never a name, an address, an email, or who read a card.
CREATE TABLE IF NOT EXISTS cards (
  code TEXT PRIMARY KEY,
  listing TEXT NOT NULL,
  answers TEXT NOT NULL,         -- JSON: question key to answer code
  consent_version TEXT NOT NULL,
  consent_time TEXT NOT NULL,
  expires TEXT NOT NULL,         -- 30 days after the card was made
  key_hash TEXT NOT NULL         -- SHA-256 of the private key, never the key itself
);

-- The limits: a salt per day, and calls counted per salted hash of the caller's address. Old days are deleted.
CREATE TABLE IF NOT EXISTS salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hits (
  day TEXT NOT NULL,
  who TEXT NOT NULL,             -- SHA-256 of the day's salt and the address
  kind TEXT NOT NULL,            -- make or read
  n INTEGER NOT NULL,
  PRIMARY KEY (day, who, kind)
);
