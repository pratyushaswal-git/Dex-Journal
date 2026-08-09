import {
  db,
  deleteMeta,
  getMeta,
  lastSyncKey,
  setMeta,
  META_FIRST_SYNC_DONE,
  META_LAST_SYNC,
  META_LAST_SYNC_AT,
} from './db';
import {
  deadCount,
  dueEntries,
  markFailed,
  markSucceeded,
  pendingCount,
  putTrade,
  putWatchlistEntry,
  PUSH_DEPENDS_ON,
} from './outbox';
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

type SyncedRow = Trade | WatchlistEntry | WatchlistList | Source;

export type SyncState = {
  running: boolean;
  lastSync: string | null;
  pending: number;
  /** Mutations that gave up. Non-zero needs a decision in Settings. */
  dead: number;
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
    lastSync: (await getMeta<string>(META_LAST_SYNC_AT)) ?? null,
    pending: await pendingCount(),
    dead: await deadCount(),
    lastError: error,
  };
  listeners.forEach((listener) => listener(state));
}

/* -------------------------------------------------------------------------
   Transport
------------------------------------------------------------------------- */

const PULL_TIMEOUT_MS = 20_000;
const PUSH_TIMEOUT_MS = 15_000;

/**
 * A request that never settles used to leave `running` true forever, killing
 * sync until the app was reloaded — invisibly, since nothing ever errored.
 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  ms: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------
   Pull — rows changed since this table's watermark, reconciled locally
------------------------------------------------------------------------- */

const LOCAL_TABLE = {
  trades: () => db.trades,
  watchlist: () => db.watchlist,
  watchlist_lists: () => db.watchlist_lists,
  sources: () => db.sources,
} as const;

type LocalStore = {
  put: (row: unknown) => Promise<unknown>;
  delete: (key: string) => Promise<unknown>;
  bulkPut: (rows: unknown[]) => Promise<unknown>;
  bulkDelete: (keys: string[]) => Promise<unknown>;
};

const storeFor = (table: SyncedTable) => LOCAL_TABLE[table]() as never as LocalStore;

/**
 * How far behind the newest row received the watermark is parked.
 *
 * Postgres `now()` is transaction-start time, so a transaction that starts at
 * T and commits at T+d becomes visible *after* a query that already saw a
 * larger `updated_at`. Rewinding past any plausible commit duration is what
 * makes that row still arrive. These are single-row upserts; 30s is orders of
 * magnitude of headroom, and re-reading 30 seconds of rows costs nothing at
 * this dataset size.
 */
const WATERMARK_LAG_MS = 30_000;

/**
 * Pulls one table and returns the newest `updated_at` it actually received,
 * or null if nothing came back.
 *
 * The watermark is derived from the rows themselves — never from a clock on
 * either side. Device skew, serverless-process skew and the gap between a
 * query and a timestamp taken after it all stop mattering.
 */
async function pullTable(table: SyncedTable, since: string | null): Promise<string | null> {
  const url = since
    ? `${ENDPOINT[table]}?since=${encodeURIComponent(since)}`
    : ENDPOINT[table];

  const response = await fetchWithTimeout(
    url,
    { headers: { accept: 'application/json' } },
    PULL_TIMEOUT_MS
  );

  if (!response.ok) {
    throw new Error(`pull ${table}: ${response.status} ${response.statusText}`);
  }

  const { rows } = (await response.json()) as { rows: SyncedRow[] };

  if (!rows.length) return null;

  // Read once, before the transaction opens — never per row, and never inside
  // the transaction, which would hold the write lock across the filtering.
  const pending = new Set(
    (await db.outbox.filter((e) => !e.dead_at && e.table === table).toArray()).map(
      (e) => e.payload.id
    )
  );

  // A row with a queued local mutation is one this device is about to make the
  // server's truth. The server's current copy of it is stale by definition, so
  // applying it here would clobber the local edit — and the pending push would
  // then resurrect it anyway, one cycle later.
  const applicable = rows.filter((row) => !pending.has(row.id));

  // Tombstones delete locally rather than being stored — a soft-deleted row
  // sitting in IndexedDB would have to be filtered out of every single read.
  const live = applicable.filter((row) => !row.deleted_at);
  const dead = applicable.filter((row) => row.deleted_at).map((row) => row.id);

  await db.transaction('rw', LOCAL_TABLE[table]() as never, async () => {
    const store = storeFor(table);
    if (live.length) await store.bulkPut(live);
    if (dead.length) await store.bulkDelete(dead);
  });

  // Every row received carries the watermark forward, skipped ones included:
  // the watermark is about delivery, not about application, and holding it
  // back for a row we chose not to apply would re-fetch it forever.
  return rows.reduce(
    (newest, row) => (newest === null || row.updated_at > newest ? row.updated_at : newest),
    null as string | null
  );
}

/** Advance one table's watermark, from data, and never backwards. */
async function advanceWatermark(table: SyncedTable, newest: string | null): Promise<void> {
  // Nothing arrived, so nothing is known to have changed. Leaving the mark
  // alone is the whole fix: a watermark advanced by a clock outruns rows that
  // were written before it but pushed after it, and they are never seen again.
  if (!newest) return;

  const next = new Date(Date.parse(newest) - WATERMARK_LAG_MS).toISOString();
  const current = await getMeta<string>(lastSyncKey(table));

  if (!current || next > current) await setMeta(lastSyncKey(table), next);
}

/* -------------------------------------------------------------------------
   Push — drain the outbox in enqueue order
------------------------------------------------------------------------- */

type PushResponse = {
  ok: true;
  row?: SyncedRow | null;
  resolved?: 'duplicate';
};

async function drainOutbox(): Promise<void> {
  const entries = await dueEntries();
  const blocked = new Set<SyncedTable>();

  for (const entry of entries) {
    if (entry.seq === undefined) continue;

    // Per-table ordering, not a global stop. Entries arrive oldest-first and a
    // table stops consuming at its first failure, so no later mutation can
    // overtake a stuck earlier one. Cross-table blocking applies only where a
    // foreign key makes it real — a stuck watchlist row must not hold back
    // every trade the user logs, which is what the old global `break` did.
    if (blocked.has(entry.table)) continue;
    if (PUSH_DEPENDS_ON[entry.table].some((dep) => blocked.has(dep))) continue;

    try {
      const response = await fetchWithTimeout(
        ENDPOINT[entry.table],
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ op: entry.op, row: entry.payload }),
        },
        PUSH_TIMEOUT_MS
      );

      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }

      const body = (await response.json()) as PushResponse;

      if (entry.op === 'put' && body.resolved === 'duplicate' && body.row) {
        await adoptDuplicate(entry.table, entry.payload.id, body.row);
        await markSucceeded(entry.seq);
        continue;
      }

      if (entry.op === 'put' && body.row) {
        await applyCanonical(entry.table, entry.seq, body.row);
      }

      await markSucceeded(entry.seq);
    } catch (error) {
      await markFailed(entry.seq, error instanceof Error ? error.message : String(error));
      blocked.add(entry.table);
    }
  }
}

/**
 * Store the row exactly as the server wrote it, so the local copy carries the
 * server's `updated_at` rather than this device's guess at it.
 *
 * Writes through `db.<table>.put`, never through `mutate()`. The two lines
 * look identical and are not: `mutate` enqueues, and enqueueing a row that
 * just came back from the server loops the queue forever.
 */
async function applyCanonical(
  table: SyncedTable,
  seq: number,
  row: SyncedRow
): Promise<void> {
  const superseded = await db.outbox
    .filter(
      (e) => e.seq !== seq && !e.dead_at && e.table === table && e.payload.id === row.id
    )
    .count();

  // A later mutation for this row is already queued and will bring back a
  // newer canonical row. Writing this one would flicker the UI back to a
  // superseded value for a cycle.
  if (superseded) return;

  await storeFor(table).put(row);
}

/**
 * Two devices created the same thing offline under different uuids, and the
 * server kept the one that arrived first. Take the winner locally and repoint
 * anything that referenced the loser.
 *
 * The repointed rows go through the normal mutation helpers on purpose: they
 * are genuine edits to real rows and have to reach the server. Only the
 * winning row itself is written directly.
 */
async function adoptDuplicate(
  table: SyncedTable,
  losingId: string,
  winner: SyncedRow
): Promise<void> {
  await db.transaction('rw', LOCAL_TABLE[table]() as never, async () => {
    const store = storeFor(table);
    await store.delete(losingId);
    await store.put(winner);
  });

  if (table === 'sources') {
    const affected = await db.trades.where('source_id').equals(losingId).toArray();
    for (const trade of affected) {
      await putTrade({ ...trade, source_id: winner.id, updated_at: new Date().toISOString() });
    }
    return;
  }

  if (table === 'watchlist_lists') {
    const affected = await db.watchlist.where('list_id').equals(losingId).toArray();
    for (const item of affected) {
      await putWatchlistEntry({
        ...item,
        list_id: winner.id,
        updated_at: new Date().toISOString(),
      });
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
  if (running || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

  running = true;
  await emit();

  try {
    // One-time migration off the shared clock-driven watermark. Deleting it
    // without seeding the per-table keys is deliberate: their absence makes
    // this cycle pull every table in full, which recovers any row that fell
    // behind the old watermark before it could be delivered.
    if ((await getMeta<string>(META_LAST_SYNC)) !== undefined) {
      await deleteMeta(META_LAST_SYNC);
    }

    await drainOutbox();

    for (const table of SYNC_TABLES) {
      const since = (await getMeta<string>(lastSyncKey(table))) ?? null;
      const newest = await pullTable(table, since);
      await advanceWatermark(table, newest);
    }

    await setMeta(META_FIRST_SYNC_DONE, true);
    // Device clock, for the Settings display only. Never a `since` value.
    await setMeta(META_LAST_SYNC_AT, new Date().toISOString());

    await emit();
  } catch (error) {
    await emit(error instanceof Error ? error.message : String(error));
  } finally {
    running = false;
  }
}

/**
 * Clear every watermark and re-pull each table from scratch.
 *
 * Three things it deliberately does not do. It does not clear the outbox:
 * queued writes are the only copy of work the server has never seen. It does
 * not clear the local tables: a full pull is a reconcile, not a truncate, and
 * clearing first would blank every screen and delete rows that exist only
 * locally behind a pending push. It does not revive dead-lettered entries,
 * which have their own control.
 */
export async function forceResync(): Promise<void> {
  for (const table of SYNC_TABLES) await deleteMeta(lastSyncKey(table));
  await deleteMeta(META_LAST_SYNC);
  await deleteMeta(META_FIRST_SYNC_DONE);
  await sync();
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
