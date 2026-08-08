import { db, getMeta, setMeta, META_FIRST_SYNC_DONE, META_LAST_SYNC } from './db';
import { dueEntries, markFailed, markSucceeded, pendingCount } from './outbox';
import type {
  Source,
  SyncedTable,
  Trade,
  WatchlistEntry,
  WatchlistList,
} from './types';

/**
 * Delta pull, outbox drain, backoff.
 *
 * Sync is entirely background work. No read waits on it, no save waits on it,
 * and it never renders a spinner — the only visible trace is the pending count
 * in the sync indicator. The one exception is the very first pull after
 * install, which has nothing local to show and so does block.
 */

// Ordered: watchlist rows reference a list, so lists land first.
const SYNC_TABLES: SyncedTable[] = [
  'sources',
  'trades',
  'watchlist_lists',
  'watchlist',
];

const ENDPOINT: Record<SyncedTable, string> = {
  trades: '/api/trades',
  watchlist: '/api/watchlist',
  watchlist_lists: '/api/watchlist-lists',
  sources: '/api/sources',
};

export type SyncState = {
  running: boolean;
  lastSync: string | null;
  pending: number;
  lastError: string | null;
};

let running = false;
const listeners = new Set<(state: SyncState) => void>();

export function subscribeToSync(listener: (state: SyncState) => void): () => void {
  listeners.add(listener);
  void emit();
  return () => listeners.delete(listener);
}

async function emit(error: string | null = null): Promise<void> {
  const state: SyncState = {
    running,
    lastSync: (await getMeta<string>(META_LAST_SYNC)) ?? null,
    pending: await pendingCount(),
    lastError: error,
  };
  listeners.forEach((listener) => listener(state));
}

/* -------------------------------------------------------------------------
   Pull — rows changed since last_sync, reconciled locally
------------------------------------------------------------------------- */

const LOCAL_TABLE = {
  trades: () => db.trades,
  watchlist: () => db.watchlist,
  watchlist_lists: () => db.watchlist_lists,
  sources: () => db.sources,
} as const;

async function pullTable(table: SyncedTable, since: string | null): Promise<string | null> {
  const url = since
    ? `${ENDPOINT[table]}?since=${encodeURIComponent(since)}`
    : ENDPOINT[table];

  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`pull ${table}: ${response.status} ${response.statusText}`);
  }

  const { rows, server_time } = (await response.json()) as {
    rows: (Trade | WatchlistEntry | WatchlistList | Source)[];
    server_time: string;
  };

  if (rows.length) {
    // Tombstones delete locally rather than being stored — a soft-deleted row
    // sitting in IndexedDB would have to be filtered out of every single read.
    const live = rows.filter((row) => !row.deleted_at);
    const dead = rows.filter((row) => row.deleted_at).map((row) => row.id);

    await db.transaction('rw', LOCAL_TABLE[table]() as never, async () => {
      const store = LOCAL_TABLE[table]() as never as {
        bulkPut: (r: unknown[]) => Promise<unknown>;
        bulkDelete: (k: string[]) => Promise<unknown>;
      };
      if (live.length) await store.bulkPut(live);
      if (dead.length) await store.bulkDelete(dead);
    });
  }

  return server_time;
}

/* -------------------------------------------------------------------------
   Push — drain the outbox in enqueue order
------------------------------------------------------------------------- */

async function drainOutbox(): Promise<void> {
  const entries = await dueEntries();

  for (const entry of entries) {
    if (entry.seq === undefined) continue;

    try {
      const response = await fetch(ENDPOINT[entry.table], {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: entry.op, row: entry.payload }),
      });

      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }

      await markSucceeded(entry.seq);
    } catch (error) {
      await markFailed(entry.seq, error instanceof Error ? error.message : String(error));
      // Stop on first failure: entries are ordered, and pushing a later
      // mutation past a stuck earlier one would apply them out of sequence.
      break;
    }
  }
}

/* -------------------------------------------------------------------------
   The cycle
------------------------------------------------------------------------- */

/**
 * Push first, then pull. A pull that ran first would hand back the server's
 * stale copy of a row this device has already changed, and last-write-wins
 * would resolve it the wrong way.
 */
export async function sync(): Promise<void> {
  if (running || typeof navigator !== 'undefined' && !navigator.onLine) return;

  running = true;
  await emit();

  try {
    await drainOutbox();

    const since = (await getMeta<string>(META_LAST_SYNC)) ?? null;
    let serverTime: string | null = null;

    for (const table of SYNC_TABLES) {
      serverTime = (await pullTable(table, since)) ?? serverTime;
    }

    // Watermark comes from the server clock, never the device's — a phone
    // running two minutes fast would skip every row written in that window.
    if (serverTime) await setMeta(META_LAST_SYNC, serverTime);
    await setMeta(META_FIRST_SYNC_DONE, true);

    running = false;
    await emit();
  } catch (error) {
    running = false;
    await emit(error instanceof Error ? error.message : String(error));
  }
}

/** True until the first successful full pull has completed. */
export async function needsFirstSync(): Promise<boolean> {
  return !(await getMeta<boolean>(META_FIRST_SYNC_DONE));
}

/* -------------------------------------------------------------------------
   Scheduling
------------------------------------------------------------------------- */

const IDLE_INTERVAL_MS = 60_000;
let timer: ReturnType<typeof setInterval> | null = null;

/**
 * Syncs on focus, on regaining connectivity, and on a slow idle timer.
 * Deliberately not tied to the 30s price poll: that one is about live prices
 * and keeps running whether or not there is anything to sync.
 */
export function startSync(): () => void {
  const run = () => void sync();

  run();
  timer = setInterval(run, IDLE_INTERVAL_MS);

  const onVisible = () => {
    if (document.visibilityState === 'visible') run();
  };

  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', run);

  return () => {
    if (timer) clearInterval(timer);
    timer = null;
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', run);
  };
}
