import Dexie, { type EntityTable } from 'dexie';
import type {
  MetaRecord,
  OutboxEntry,
  Source,
  TokenMeta,
  Trade,
  WatchlistEntry,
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

export { db };

/* -------------------------------------------------------------------------
   meta — small key/value store for sync bookkeeping and settings
------------------------------------------------------------------------- */

export const META_LAST_SYNC = 'last_sync';
export const META_FIRST_SYNC_DONE = 'first_sync_done';

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const record = await db.meta.get(key);
  return record?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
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
