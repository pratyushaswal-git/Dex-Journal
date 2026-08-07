import 'server-only';

import { NextResponse } from 'next/server';
import { supabaseAdmin } from './supabase-admin';
import type { SyncedTable } from './types';

/**
 * The shared body of every sync route. Pull deltas, push one mutation.
 * These routes exist only because the service role key can't reach the
 * browser — they carry no business logic and no derived math.
 */

export async function pullDeltas(table: SyncedTable, request: Request) {
  const since = new URL(request.url).searchParams.get('since');

  let query = supabaseAdmin().from(table).select('*');
  // No `since` means first launch after install: pull everything, tombstones
  // included, so a row deleted before this device existed doesn't come back.
  if (since) query = query.gt('updated_at', since);

  const { data, error } = await query.order('updated_at', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 502 });
  }

  return NextResponse.json(
    { rows: data ?? [], server_time: new Date().toISOString() },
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
    const { error } = await supabaseAdmin()
      .from(table)
      .update({ deleted_at: row.deleted_at ?? new Date().toISOString() })
      .eq('id', row.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 502 });
    return NextResponse.json({ ok: true });
  }

  if (op !== 'put') {
    return NextResponse.json({ error: `unknown op: ${op}` }, { status: 400 });
  }

  // Last-write-wins: single user, one device at a time in practice, so arrival
  // order is the resolution and the updated_at trigger records it.
  const { error } = await supabaseAdmin().from(table).upsert(row, { onConflict: 'id' });

  if (error) return NextResponse.json({ error: error.message }, { status: 502 });
  return NextResponse.json({ ok: true });
}
