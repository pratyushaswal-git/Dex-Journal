import Dexie, { type EntityTable } from 'dexie';
import type {
  MetaRecord,
  OutboxEntry,
  Source,
  SyncedTable,
  TokenMeta,
  Trade,
  WatchlistEntry,
  WatchlistList,
} from './types';

/**
 * IndexedDB is the read path. Every screen — journal, watchlist, day-wise
 * P&L, every insights panel — reads from here and only here. Supabase is a
 * sync target, never a query source.
 *
 * Import this from client components only.
 */

export type DexJournalDb = Dexie & {
  trades: EntityTable<Trade, 'id'>;
  sources: EntityTable<Source, 'id'>;
  watchlist: EntityTable<WatchlistEntry, 'id'>;
  watchlist_lists: EntityTable<WatchlistList, 'id'>;
  tokens: EntityTable<TokenMeta, 'contract_address'>;
  outbox: EntityTable<OutboxEntry, 'seq'>;
  meta: EntityTable<MetaRecord, 'key'>;
};

const db = new Dexie('dex-journal') as DexJournalDb;

db.version(1).stores({
  // Only indexed fields are listed; the rest of each row is stored as-is.
  trades: 'id, entry_at, status, contract_address, updated_at, source_id',
  sources: 'id, name, updated_at',
  watchlist: 'id, contract_address, updated_at',
  tokens: 'contract_address',
  // ++seq keeps drain order equal to enqueue order.
  outbox: '++seq, table, next_attempt_at',
  meta: 'key',
});

// Named watchlists. Dexie carries forward every store not restated here.
// created_at is indexed because the chips render in creation order — Dexie
// throws SchemaError on orderBy against an unindexed key, and the throw
// surfaces as a component that simply never renders.
db.version(2).stores({
  watchlist: 'id, contract_address, updated_at, list_id',
  watchlist_lists: 'id, name, updated_at, created_at',
});

export { db };

/* -------------------------------------------------------------------------
   meta — small key/value store for sync bookkeeping and settings
------------------------------------------------------------------------- */

/**
 * @deprecated One watermark for four tables, advanced from a clock. Read once
 * after the upgrade so it can be deleted; never written again. Its absence is
 * what makes the first cycle pull every table in full.
 */
export const META_LAST_SYNC = 'last_sync';
export const META_FIRST_SYNC_DONE = 'first_sync_done';

/**
 * Per-table high-water mark, derived from the rows themselves — never from a
 * device clock or a server clock. One key per table, because a shared one is
 * advanced by whichever table was pulled last and skips anything written to
 * the others during those round trips.
 */
export const lastSyncKey = (table: SyncedTable) => `last_sync:${table}`;

/**
 * When the last cycle finished, by this device's clock. Display only — the
 * Settings screen reads it. Never compare it against `updated_at`.
 */
export const META_LAST_SYNC_AT = 'last_sync_at';

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const record = await db.meta.get(key);
  return record?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function deleteMeta(key: string): Promise<void> {
  await db.meta.delete(key);
}

/**
 * The list new entries go to when none is chosen. Null only before the first
 * sync has brought the default list down.
 */
export async function defaultWatchlistId(): Promise<string | null> {
  const list = await db.watchlist_lists.filter((l) => l.is_default).first();
  return list?.id ?? null;
}

/* -------------------------------------------------------------------------
   token metadata cache — immutable, never expires
------------------------------------------------------------------------- */

export async function getCachedToken(
  contractAddress: string
): Promise<TokenMeta | undefined> {
  return db.tokens.get(contractAddress);
}

export async function cacheToken(token: TokenMeta): Promise<void> {
  await db.tokens.put(token);
}
