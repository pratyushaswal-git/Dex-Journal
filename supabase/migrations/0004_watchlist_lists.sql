-- Named watchlists: Runners · Blue chips · CT calls.
--
-- A separate table rather than a `list_name` column on watchlist, because the
-- design's `+` chip creates a list before it has any members. A list derived
-- from its entries cannot exist while empty, so it could never be created that
-- way. This also makes renaming one row instead of N.
--
-- list_id is nullable: an entry added with no list selected is ungrouped, and
-- every watchlist row that existed before this migration stays valid.

create table if not exists watchlist_lists (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists watchlist_lists_sync_idx on watchlist_lists (updated_at);

-- Names are unique among live lists only, so a deleted name can be reused.
create unique index if not exists watchlist_lists_name_idx
  on watchlist_lists (name)
  where deleted_at is null;

create trigger watchlist_lists_set_updated_at
  before update on watchlist_lists
  for each row execute function set_updated_at();

alter table watchlist
  add column if not exists list_id uuid references watchlist_lists (id) on delete set null;

create index if not exists watchlist_list_idx on watchlist (list_id);

alter table watchlist_lists enable row level security;
revoke all on watchlist_lists from anon, authenticated;
