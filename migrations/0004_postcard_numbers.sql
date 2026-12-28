CREATE TABLE IF NOT EXISTS postcard_numbers (
  serial INTEGER PRIMARY KEY AUTOINCREMENT,
  postcard_id TEXT NOT NULL UNIQUE REFERENCES postcards(id) ON DELETE CASCADE
);

CREATE TRIGGER IF NOT EXISTS number_new_postcard
AFTER INSERT ON postcards
BEGIN
  INSERT INTO postcard_numbers (postcard_id) VALUES (NEW.id);
END;

INSERT INTO postcard_numbers (postcard_id)
SELECT id FROM postcards
WHERE NOT EXISTS (SELECT 1 FROM postcard_numbers WHERE postcard_id = postcards.id)
ORDER BY created_at, id;
