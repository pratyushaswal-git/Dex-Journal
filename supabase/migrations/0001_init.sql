-- DEX Journal — initial schema.
--
-- Supabase is the sync target and backup, not the read path. Every screen
-- reads from IndexedDB; this database exists so the data survives a lost
-- phone and so a second device can catch up.
--
-- Region must be ap-south-1 (Mumbai). It is fixed at project creation and
-- cannot be changed — verify before running this.

-- ---------------------------------------------------------------------------
-- updated_at maintenance
--
-- Maintained by a trigger on every table, never by application code. Delta
-- sync pulls rows where updated_at > last_sync, so a single missed write here
-- means a row silently never syncs again.
-- ---------------------------------------------------------------------------

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- sources
-- ---------------------------------------------------------------------------

create table if not exists sources (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique,
  kind         text not null default 'kol' check (kind in ('self', 'kol')),
  platform     text,
  active       boolean not null default true,
  last_used_at timestamptz,
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists sources_sync_idx on sources (updated_at);

create trigger sources_set_updated_at
  before update on sources
  for each row execute function set_updated_at();

insert into sources (name, kind)
values ('Self', 'self')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- trades
--
-- P&L is computed from the price ratio, not mcap — see lib/metrics.ts, which
-- is the single implementation. Nothing here derives it.
-- ---------------------------------------------------------------------------

create table if not exists trades (
  id               uuid primary key default gen_random_uuid(),

  contract_address text not null,
  chain            text not null,
  pair_address     text,
  dex              text,
  symbol           text not null,
  token_name       text,

  entry_at         timestamptz not null,
  entry_mcap       numeric not null,
  entry_price      numeric not null,
  entry_liquidity  numeric,
  size_usd         numeric not null check (size_usd > 0),

  exit_at          timestamptz,
  exit_mcap        numeric,
  exit_price       numeric,

  status           text not null default 'open'
                   check (status in ('open', 'closed', 'rugged')),
  entry_method     text not null default 'live'
                   check (entry_method in ('live', 'manual')),

  source_id        uuid not null references sources (id),
  note             text,

  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists trades_status_idx on trades (status);
create index if not exists trades_entry_idx  on trades (entry_at desc);
create index if not exists trades_ca_idx     on trades (contract_address);
create index if not exists trades_sync_idx   on trades (updated_at);

create trigger trades_set_updated_at
  before update on trades
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- watchlist
-- ---------------------------------------------------------------------------

create table if not exists watchlist (
  id               uuid primary key default gen_random_uuid(),
  contract_address text not null unique,
  chain            text not null,
  symbol           text,
  token_name       text,
  added_mcap       numeric,
  note             text,
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists watchlist_sync_idx on watchlist (updated_at);

create trigger watchlist_set_updated_at
  before update on watchlist
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Access
--
-- Single user, no user table. RLS is on with no policies, which denies anon
-- and authenticated outright. The sync routes reach these tables with the
-- service role key server-side; that key never reaches the browser.
-- ---------------------------------------------------------------------------

alter table sources   enable row level security;
alter table trades    enable row level security;
alter table watchlist enable row level security;

revoke all on sources, trades, watchlist from anon, authenticated;

-- ---------------------------------------------------------------------------
-- trade_stats
--
-- For poking at data in the Supabase dashboard only. NOT on the runtime path,
-- and no screen may read from it — lib/metrics.ts is the single implementation
-- and two copies of the same formula is how the journal total ends up
-- disagreeing with the insights total.
-- ---------------------------------------------------------------------------

create or replace view trade_stats as
select
  t.id,
  t.symbol,
  t.chain,
  s.name as source,
  t.size_usd,
  t.entry_mcap,
  t.exit_mcap,
  t.status,
  case
    when t.status = 'rugged' then 0
    when t.exit_price is null then null
    else t.exit_price / nullif(t.entry_price, 0)
  end as multiple,
  case
    when t.status = 'rugged' then -t.size_usd
    when t.exit_price is null then null
    else t.size_usd * (t.exit_price / nullif(t.entry_price, 0) - 1)
  end as pnl_usd,
  case
    when t.exit_at is null then null
    else extract(epoch from (t.exit_at - t.entry_at)) / 60
  end as hold_mins,
  t.entry_at,
  t.exit_at
from trades t
join sources s on s.id = t.source_id
where t.deleted_at is null;
