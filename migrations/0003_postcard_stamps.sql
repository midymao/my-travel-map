CREATE TABLE postcard_stamps (
  postcard TEXT NOT NULL REFERENCES postcards(id) ON DELETE CASCADE,
  visitor TEXT NOT NULL,
  PRIMARY KEY(postcard, visitor)
);
