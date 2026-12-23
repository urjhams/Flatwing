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
