'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, META_FIRST_SYNC_DONE } from '@/lib/db';
import { subscribeToSync, type SyncState } from '@/lib/sync';

/**
 * Is a screen still filling, or is it genuinely empty?
 *
 * Every screen used to answer this with `trades ?? []`, which collapses two
 * different facts. `useLiveQuery` returns **undefined** until its query
 * resolves and **[]** when the table really is empty — flattening them meant
 * the first paint of the Journal asserted "No trades yet" and then flipped to
 * a list, which is both a flash and a lie.
 *
 * Same distinction the spec already makes for a win rate over zero settled
 * trades: unknown and zero are not the same number.
 *
 * There is a second case IndexedDB cannot see. On a fresh install the local
 * mirror is empty and *correct* — the data is on the server and the first pull
 * is still in flight. The spec calls for a progress state there; `sync.ts` has
 * recorded `first_sync_done` since Session 2 and nothing had ever read it.
 *
 * The skeleton is shown while:
 *   - the Dexie query has not resolved, or
 *   - the table is empty, the first sync has never completed, and a sync is
 *     running right now.
 *
 * That last clause is what stops a fresh install with nothing on the server —
 * or one that is offline — from skeletoning forever: as soon as the attempt
 * finishes, success or failure, the real empty state shows.
 */
export function useLoading(rows: unknown[] | number | undefined): boolean {
  const firstSyncDone = useLiveQuery(
    () => db.meta.get(META_FIRST_SYNC_DONE).then((record) => record?.value === true),
    [],
    undefined
  );

  const [sync, setSync] = useState<SyncState | null>(null);
  useEffect(() => subscribeToSync(setSync), []);

  // A count query (`.count()`) says the same two things a row array does:
  // undefined is "not read yet", 0 is "there are none".
  if (rows === undefined) return true;
  if (typeof rows === 'number' ? rows > 0 : rows.length > 0) return false;

  // Empty table: only a first pull that is actually running justifies a
  // skeleton. `undefined` here means the meta lookup itself is still pending.
  return firstSyncDone === false && sync?.running === true;
}
