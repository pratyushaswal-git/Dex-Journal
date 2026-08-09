/**
 * Row shapes shared by IndexedDB, the sync routes and Supabase.
 *
 * Timestamps are ISO strings, not Date objects: Dexie stores them verbatim,
 * they sort lexicographically, and they survive the JSON round trip to the
 * sync routes without a serialisation step in the middle.
 */

export type TradeStatus = 'open' | 'closed' | 'rugged';
export type EntryMethod = 'live' | 'manual';
export type SourceKind = 'self' | 'kol';

export type Source = {
  id: string;
  name: string;
  kind: SourceKind;
  platform: string | null;
  active: boolean;
  last_used_at: string | null;
  updated_at: string;
  deleted_at: string | null;
  created_at: string;
};

export type Trade = {
  id: string;

  contract_address: string;
  chain: string;
  pair_address: string | null;
  dex: string | null;
  symbol: string;
  token_name: string | null;

  entry_at: string;
  entry_mcap: number;
  entry_price: number;
  entry_liquidity: number | null;
  size_usd: number;

  exit_at: string | null;
  exit_mcap: number | null;
  exit_price: number | null;

  status: TradeStatus;
  entry_method: EntryMethod;

  source_id: string;
  note: string | null;

  updated_at: string;
  deleted_at: string | null;
  created_at: string;
};

export type WatchlistEntry = {
  id: string;
  contract_address: string;
  chain: string;
  symbol: string | null;
  token_name: string | null;
  added_mcap: number | null;
  /** The delta is computed from this, not from mcap — see migration 0003. */
  added_price: number | null;
  /** Null means ungrouped — it shows under All and under no named list. */
  list_id: string | null;
  note: string | null;
  updated_at: string;
  deleted_at: string | null;
  created_at: string;
};

/**
 * Immutable token metadata, cached by contract address and never expired.
 * A repeat trade on the same token fetches price only.
 */
export type TokenMeta = {
  contract_address: string;
  chain: string;
  symbol: string;
  token_name: string | null;
  pair_address: string | null;
  dex: string | null;
  cached_at: string;
};

export type WatchlistList = {
  id: string;
  name: string;
  /**
   * Where entries go when no list is chosen. Exactly one live list carries
   * this, it cannot be deleted, and it can be renamed without losing the role.
   */
  is_default: boolean;
  updated_at: string;
  deleted_at: string | null;
  created_at: string;
};

/** Tables that sync. `tokens`, `outbox` and `meta` are local-only. */
export type SyncedTable =
  | 'trades'
  | 'watchlist'
  | 'watchlist_lists'
  | 'sources';

export type OutboxOp = 'put' | 'delete';

export type OutboxEntry = {
  /** Monotonic; drained in order so a create never lands after its update. */
  seq?: number;
  table: SyncedTable;
  op: OutboxOp;
  /** The full row for `put`; `{ id }` for `delete`. */
  payload: Record<string, unknown> & { id: string };
  attempts: number;
  created_at: string;
  /** ISO. Set by backoff after a failure; not retried before this. */
  next_attempt_at: string;
  last_error: string | null;
  /**
   * ISO once the entry has failed MAX_ATTEMPTS times and stopped being retried.
   * A dead entry no longer blocks its table, which is the point: before this,
   * one permanently failing mutation stalled every mutation queued behind it.
   * Surfaced in Settings, where it can be retried or discarded. Undefined on
   * rows written before this field existed.
   */
  dead_at?: string | null;
};

export type MetaRecord = {
  key: string;
  value: unknown;
};
