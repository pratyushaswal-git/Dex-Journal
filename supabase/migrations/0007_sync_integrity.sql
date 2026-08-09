-- Sync integrity.
--
-- Every set_updated_at trigger was `before update` only, and the sync route
-- upserts the client's whole row — so an INSERT kept whatever updated_at the
-- device sent. A row created at 10:00 on a phone and pushed at 14:00 landed on
-- the server stamped 10:00, behind every other device's watermark, and was
-- never delivered to any of them. Syncing again could not help: the watermark
-- had already passed it.
--
-- The proof was in the data before this ran: created rows carried millisecond
-- timestamps identical to created_at (20:30:13.452), while edited rows carried
-- Postgres microsecond values (20:18:45.678359).
--
-- updated_at is a sync mechanism, not a fact about the user's data. The server
-- owns it on every write path, insert included.

-- ---------------------------------------------------------------------------
-- 1. before insert or update, on all four synced tables
-- ---------------------------------------------------------------------------

drop trigger if exists sources_set_updated_at         on sources;
drop trigger if exists trades_set_updated_at          on trades;
drop trigger if exists watchlist_set_updated_at       on watchlist;
drop trigger if exists watchlist_lists_set_updated_at on watchlist_lists;

create trigger sources_set_updated_at
  before insert or update on sources
  for each row execute function set_updated_at();

create trigger trades_set_updated_at
  before insert or update on trades
  for each row execute function set_updated_at();

create trigger watchlist_set_updated_at
  before insert or update on watchlist
  for each row execute function set_updated_at();

create trigger watchlist_lists_set_updated_at
  before insert or update on watchlist_lists
  for each row execute function set_updated_at();

-- auth_attempts keeps its `before update` trigger deliberately: one fixed row,
-- inserted once at bootstrap, and it does not sync.

-- ---------------------------------------------------------------------------
-- 2. watchlist.contract_address: unique among LIVE rows only
--
-- The plain UNIQUE spans tombstones, so removing a token and adding it back
-- fails 23505 forever — on a single device, not just across two. That failure
-- then sat in the outbox retrying indefinitely and stalled every mutation
-- queued behind it. watchlist_lists already scopes its name index this way
-- (0004); this brings watchlist in line.
--
-- sources.name stays a plain UNIQUE: sources are archived (active = false),
-- never tombstoned, so there is no dead row to make room for.
-- ---------------------------------------------------------------------------

alter table watchlist drop constraint if exists watchlist_contract_address_key;

create unique index if not exists watchlist_ca_live_idx
  on watchlist (contract_address)
  where deleted_at is null;

-- No data backfill. Rows written before this migration keep their device
-- timestamps, and that is fine: the client drops its old shared watermark on
-- first launch after the upgrade, so every table is pulled in full once.
