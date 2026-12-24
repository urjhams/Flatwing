-- The relay's limits: a salt per day, calls and neurons per salted hash of the caller's address, and one row a day
-- for the whole relay (who = 'everybody') with its calls and its neurons. Neurons are reserved, or used once the
-- answer says so. Nothing else is stored. Old days are deleted with the first call of a new one.
CREATE TABLE IF NOT EXISTS salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hits (
  day TEXT NOT NULL,
  who TEXT NOT NULL,             -- SHA-256 of the day's salt and the address
  n INTEGER NOT NULL,
  neurons INTEGER NOT NULL DEFAULT 0, -- of this address, or of the whole relay
  PRIMARY KEY (day, who)
);
