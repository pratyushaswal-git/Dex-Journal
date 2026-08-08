-- Let the PIN be changed from the app.
--
-- APP_PIN_HASH is an environment variable, so a running app cannot rewrite it
-- — changing the PIN meant editing .env.local and redeploying. The hash now
-- lives beside the lockout state, in the same single row.
--
-- The env var stays as the bootstrap: it is what gets used until a PIN has
-- been set in the app, so a fresh deploy is never locked out of itself.
-- Once pin_hash is set, it wins.
--
-- auth_attempts is now "the one row that holds auth state" rather than
-- attempts alone. Kept under the old name so 0002 does not have to be edited.

alter table auth_attempts add column if not exists pin_hash text;

comment on column auth_attempts.pin_hash is
  'bcrypt hash set from the app. Overrides APP_PIN_HASH when present.';
