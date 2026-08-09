import 'server-only';

import { NextResponse } from 'next/server';
import { supabaseAdmin } from './supabase-admin';
import type { SyncedTable } from './types';

/**
 * The shared body of every sync route. Pull deltas, push one mutation.
 * These routes exist only because the service role key can't reach the
 * browser — they carry no business logic and no derived math.
 */

/**
 * The column each table is unique on besides its id. Used only to resolve a
 * 23505, where two devices created the same thing under different uuids.
 */
const NATURAL_KEY: Partial<Record<SyncedTable, string>> = {
  watchlist: 'contract_address',
  watchlist_lists: 'name',
  sources: 'name',
};

/** Tables whose natural-key index covers live rows only (see migration 0007). */
const LIVE_SCOPED: SyncedTable[] = ['watchlist', 'watchlist_lists'];

export async function pullDeltas(table: SyncedTable, request: Request) {
  const since = new URL(request.url).searchParams.get('since');

  let query = supabaseAdmin().from(table).select('*');
  // No `since` means first launch after install — or a force resync: pull
  // everything, tombstones included, so a row deleted before this device
  // existed doesn't come back.
  //
  // Inclusive, not `gt`. The client's watermark is now a value taken from the
  // data itself with a safety lag subtracted, so the boundary row must come
  // back rather than be skipped. Re-delivery is free — bulkPut is keyed on id
  // and idempotent — while a skipped row is gone for good.
  if (since) query = query.gte('updated_at', since);

  const { data, error } = await query
    .order('updated_at', { ascending: true })
    // Stable tiebreaker for rows sharing a timestamp.
    .order('id', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 502 });
  }

  return NextResponse.json(
    {
      rows: data ?? [],
      // The client derives its watermark from the rows themselves and ignores
      // this. Kept for one release so a service-worker-cached older bundle,
      // which reads it, still advances.
      server_time: new Date().toISOString(),
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}

export async function pushMutation(table: SyncedTable, request: Request) {
  let body: { op?: string; row?: Record<string, unknown> };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'malformed body' }, { status: 400 });
  }

  const { op, row } = body;

  if (!row || typeof row.id !== 'string') {
    return NextResponse.json({ error: 'row.id required' }, { status: 400 });
  }

  if (op === 'delete') {
    // Tombstone rather than a hard delete, so the deletion propagates instead
    // of the row silently reappearing on another device's next pull.
    const { data, error } = await supabaseAdmin()
      .from(table)
      .update({ deleted_at: row.deleted_at ?? new Date().toISOString() })
      .eq('id', row.id)
      .select()
      // Matching no rows is not a failure: it happens when a create was
      // dead-lettered and the row was then deleted. The answer is still
      // "settled, nothing to do".
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 502 });
    return NextResponse.json({ ok: true, row: data ?? null });
  }

  if (op !== 'put') {
    return NextResponse.json({ error: `unknown op: ${op}` }, { status: 400 });
  }

  // The client never sets updated_at. Migration 0007's `before insert or
  // update` trigger is what actually guarantees this — stripping the field
  // here would not be enough on its own, since a column default only applies
  // to an insert — but sending it at all would be sending a device clock into
  // a column the sync protocol depends on.
  const { updated_at: _clientClock, ...clean } = row;

  // Last-write-wins by arrival: single user, and the trigger records the win.
  const { data, error } = await supabaseAdmin()
    .from(table)
    .upsert(clean, { onConflict: 'id' })
    .select()
    .single();

  if (!error) return NextResponse.json({ ok: true, row: data });

  if (error.code === '23505') {
    return resolveDuplicate(table, row as Record<string, unknown> & { id: string }, error.message);
  }

  return NextResponse.json({ error: error.message }, { status: 502 });
}

/**
 * Two devices created the same thing offline — the same token, the same
 * caller name — and generated different uuids for it. The second push then
 * violates a natural-key unique index and, before this, retried forever and
 * stalled every mutation queued behind it.
 *
 * The existing server row wins as-is. No field merging: this is one user
 * adding the same thing twice, so the content is the same thing twice.
 *
 * Returns **200**, not a conflict status, because the client's question is
 * "is this entry settled?" and the answer is yes. The response names the
 * winning row so the client can repoint its local references onto it.
 *
 * The conflict target stays `id` rather than the natural key: `id` is the only
 * join key the system has (`trades.source_id`, `watchlist.list_id`), so
 * resolving server-side under the natural key would leave the losing device's
 * foreign keys pointing at a row that does not exist.
 */
async function resolveDuplicate(
  table: SyncedTable,
  row: Record<string, unknown> & { id: string },
  originalError: string
) {
  const column = NATURAL_KEY[table];
  const value = column ? row[column] : undefined;

  if (!column || value === undefined || value === null) {
    return NextResponse.json({ error: originalError }, { status: 502 });
  }

  let lookup = supabaseAdmin().from(table).select('*').eq(column, value);
  if (LIVE_SCOPED.includes(table)) lookup = lookup.is('deleted_at', null);

  const { data: existing, error } = await lookup.maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 502 });

  // Nothing on the natural key, or the winner is this very row — the 23505
  // came from somewhere else, or from a race. Let backoff have it.
  if (!existing || existing.id === row.id) {
    return NextResponse.json({ error: originalError }, { status: 502 });
  }

  return NextResponse.json({ ok: true, resolved: 'duplicate', row: existing });
}
