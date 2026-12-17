CREATE TABLE postcards (
  id TEXT PRIMARY KEY,
  cover TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('request', 'message')),
  email TEXT,
  name TEXT,
  message TEXT,
  visibility TEXT NOT NULL CHECK (visibility IN ('private', 'pending', 'public')),
  created_at TEXT NOT NULL,
  replied_at TEXT,
  reply TEXT
);

CREATE INDEX postcards_board ON postcards (visibility, created_at DESC, id DESC);
CREATE INDEX postcards_inbox ON postcards (created_at DESC, id DESC);

CREATE TABLE postcard_limits (
  visitor TEXT NOT NULL,
  hour INTEGER NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (visitor, hour)
);
