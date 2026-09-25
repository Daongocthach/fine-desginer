BEGIN;

-- Username is now the only account identifier.
ALTER TABLE users DROP COLUMN IF EXISTS email;

COMMIT;
