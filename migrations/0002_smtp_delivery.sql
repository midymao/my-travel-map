ALTER TABLE postcards ADD COLUMN send_state TEXT NOT NULL DEFAULT 'ready'
  CHECK (send_state IN ('ready', 'sending', 'uncertain', 'sent'));
UPDATE postcards SET send_state = 'sent' WHERE replied_at IS NOT NULL;
