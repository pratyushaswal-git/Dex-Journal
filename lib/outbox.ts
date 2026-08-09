import { db } from './db';
import type { OutboxEntry, OutboxOp, SyncedTable } from './types';

/**
 * The persistent mutation queue.
 *
 * Tapping "Log entry" writes to IndexedDB, updates the UI and fires the haptic
 * synchronously, in one frame. The network write happens afterward, from here.
 * Nothing the user does waits on a network.
 *
 * Queued mutations live in IndexedDB, so they survive app close, tab kill and
 * reboot. A trade logged in a lift with no signal syncs when signal returns.
 */

/** Local table for each synced table name — same names, kept explicit. */
const TABLES = {
  trades: () => db.trades,
  watchlist: () => db.watchlist,
  watchlist_lists: () => db.watchlist_lists,
  sources: () => db.sources,
} as const;

/**
 * Applies a write locally and queues it for push, in a single transaction.
 * Either both happen or neither does — a local row with no outbox entry would
 * never reach the server, and an outbox entry with no local row would flicker
 * into existence on the next pull.
 */
export async function mutate<T extends { id: string }>(
  table: SyncedTable,
  op: OutboxOp,
  row: T
): Promise<void> {
  const now = new Date().toISOString();

  await db.transaction('rw', [TABLES[table]() as never, db.outbox], async () => {
    if (op === 'put') {
      await (TABLES[table]() as never as { put: (r: T) => Promise<unknown> }).put(row);
    } else {
      // Delete locally rather than soft-deleting. A row left in IndexedDB with
      // deleted_at set would have to be filtered out of every single read, and
      // the one place that forgot would show a deleted row. The tombstone
      // pushed below is what propagates the deletion to other devices — and
      // it is also how sync.ts reconciles one coming the other way.
      await (
        TABLES[table]() as never as { delete: (id: string) => Promise<unknown> }
      ).delete(row.id);
    }

    await db.outbox.add({
      table,
      op,
      payload: op === 'put' ? row : { id: row.id, deleted_at: now },
      attempts: 0,
      created_at: now,
      next_attempt_at: now,
      last_error: null,
      dead_at: null,
    });
  });
}

/**
 * A push to the key table needs the value tables to have landed first, from
 * the foreign keys: `trades.source_id` is NOT NULL and references sources,
 * `watchlist.list_id` references watchlist_lists. Used by the drain, which
 * blocks per table rather than stopping outright — so a stuck watchlist row
 * no longer holds back every trade you log.
 */
export const PUSH_DEPENDS_ON: Record<SyncedTable, SyncedTable[]> = {
  sources: [],
  watchlist_lists: [],
  trades: ['sources'],
  watchlist: ['watchlist_lists'],
};

/** Convenience wrappers — these are what feature code should call. */
export const putTrade = (row: import('./types').Trade) => mutate('trades', 'put', row);
export const deleteTrade = (id: string) =>
  mutate('trades', 'delete', { id } as import('./types').Trade);
export const putWatchlistEntry = (row: import('./types').WatchlistEntry) =>
  mutate('watchlist', 'put', row);
export const deleteWatchlistEntry = (id: string) =>
  mutate('watchlist', 'delete', { id } as import('./types').WatchlistEntry);
export const putSource = (row: import('./types').Source) =>
  mutate('sources', 'put', row);
export const putWatchlistList = (row: import('./types').WatchlistList) =>
  mutate('watchlist_lists', 'put', row);
export const deleteWatchlistList = (id: string) =>
  mutate('watchlist_lists', 'delete', { id } as import('./types').WatchlistList);

/** Mutations still trying. Drives the sync indicator; excludes dead entries. */
export function pendingCount(): Promise<number> {
  return db.outbox.filter((entry) => !entry.dead_at).count();
}

/** Mutations that have given up and need a decision. Settings shows these. */
export function deadCount(): Promise<number> {
  return db.outbox.filter((entry) => !!entry.dead_at).count();
}

export function deadEntries(): Promise<OutboxEntry[]> {
  return db.outbox.filter((entry) => !!entry.dead_at).toArray();
}

/** Put every dead entry back in the queue, from the top. */
export async function retryDead(): Promise<void> {
  const now = new Date().toISOString();
  const dead = await deadEntries();

  await db.transaction('rw', db.outbox, async () => {
    for (const entry of dead) {
      if (entry.seq === undefined) continue;
      await db.outbox.update(entry.seq, {
        dead_at: null,
        attempts: 0,
        next_attempt_at: now,
      });
    }
  });
}

/** Abandon one dead entry. The local row stays; only the push is given up. */
export async function discardDead(seq: number): Promise<void> {
  await db.outbox.delete(seq);
}

/**
 * Entries due for a push attempt now, oldest first.
 *
 * Ordering by the `seq` primary key and filtering afterwards is deliberate:
 * `where('next_attempt_at').limit(n).sortBy('seq')` truncates on the wrong
 * index first, so with a deep queue it sorts an arbitrary subset and enqueue
 * order — which a create-then-update pair depends on — is not honoured.
 */
export async function dueEntries(limit = 50) {
  const now = new Date().toISOString();
  return db.outbox
    .orderBy('seq')
    .filter((entry) => !entry.dead_at && entry.next_attempt_at <= now)
    .limit(limit)
    .toArray();
}

/* -------------------------------------------------------------------------
   Backoff
------------------------------------------------------------------------- */

const BASE_DELAY_MS = 2_000;
const MAX_DELAY_MS = 5 * 60_000;

/**
 * Exponential with full jitter. Jitter matters even for one user: without it,
 * a queue that failed together retries together and fails together again.
 */
export function backoffDelay(attempts: number): number {
  const capped = Math.min(BASE_DELAY_MS * 2 ** attempts, MAX_DELAY_MS);
  return Math.round(capped * (0.5 + Math.random() * 0.5));
}

/**
 * Roughly twenty minutes of retrying, given the 5-minute backoff cap. Past
 * this the entry is dead: a mutation that has failed eight times is failing
 * for a reason retrying will not fix, and leaving it in the queue means it
 * blocks its table forever.
 */
const MAX_ATTEMPTS = 8;

export async function markFailed(seq: number, error: string): Promise<void> {
  const entry = await db.outbox.get(seq);
  if (!entry) return;

  const attempts = entry.attempts + 1;

  if (attempts >= MAX_ATTEMPTS) {
    await db.outbox.update(seq, {
      attempts,
      last_error: error.slice(0, 300),
      dead_at: new Date().toISOString(),
    });
    return;
  }

  await db.outbox.update(seq, {
    attempts,
    last_error: error.slice(0, 300),
    next_attempt_at: new Date(Date.now() + backoffDelay(attempts)).toISOString(),
  });
}

export async function markSucceeded(seq: number): Promise<void> {
  await db.outbox.delete(seq);
}
