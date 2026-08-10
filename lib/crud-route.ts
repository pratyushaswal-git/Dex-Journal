import 'server-only';

import { NextResponse } from 'next/server';
import { supabaseAdmin } from './supabase-admin';

/**
 * The shared body of every resource route. Online-only, so Supabase is queried
 * directly on every read and every write — no delta pull, no outbox, no
 * watermark reconciliation. What was `lib/sync-route.ts` is deleted.
 *
 * `deleted_at` is left in the schema (harmless) but no code writes or reads it:
 * deletes are hard, since nothing pulls deltas any more.
 */

const NO_STORE = { 'cache-control': 'no-store' };

export type CrudTable = 'trades' | 'sources' | 'watchlist' | 'watchlist_lists';

/**
 * List every live row on the table, oldest first by id (the client sorts). The
 * dataset is a single user's lifetime of trades — a few thousand rows at most —
 * so returning the whole table in one shot is well inside a request budget.
 */
export async function listRows(table: CrudTable) {
  const { data, error } = await supabaseAdmin()
    .from(table)
    .select('*')
    .is('deleted_at', null)
    .order('id', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 502 });
  return NextResponse.json({ rows: data ?? [] }, { headers: NO_STORE });
}

/**
 * Insert a row. The client sends an optimistic id (the same one it stores in
 * its cache), and the server accepts it — that keeps optimistic reconciliation
 * a simple `mutate(...)` on the same key rather than a two-step "swap the id"
 * dance. `updated_at` and `created_at` are never accepted from the client; the
 * insert trigger from migration 0007 sets `updated_at`, and the column default
 * sets `created_at` when it is not supplied.
 */
export async function createRow(table: CrudTable, request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'malformed body' }, { status: 400 });
  }

  const clean = strip(body);
  if (typeof clean.id !== 'string') {
    return NextResponse.json({ error: 'id required' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin()
    .from(table)
    .insert(clean)
    .select()
    .single();

  if (error) {
    // Duplicate — likely a repeat submit from a flaky network. Return the
    // existing row so the client's optimistic entry reconciles onto it rather
    // than being rolled back.
    if (error.code === '23505') {
      const { data: existing } = await supabaseAdmin()
        .from(table)
        .select('*')
        .eq('id', clean.id)
        .maybeSingle();
      if (existing) return NextResponse.json({ row: existing }, { headers: NO_STORE });
    }
    return NextResponse.json({ error: error.message }, { status: 502 });
  }

  return NextResponse.json({ row: data }, { headers: NO_STORE });
}

/** Partial update by id. The route decides what fields exist; the client sends only what changed. */
export async function updateRow(table: CrudTable, id: string, request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'malformed body' }, { status: 400 });
  }

  const clean = strip(body);
  // Do not let the client rewrite its own id.
  delete clean.id;

  const { data, error } = await supabaseAdmin()
    .from(table)
    .update(clean)
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 502 });
  if (!data) return NextResponse.json({ error: 'not found' }, { status: 404 });

  return NextResponse.json({ row: data }, { headers: NO_STORE });
}

export async function deleteRow(table: CrudTable, id: string) {
  const { error } = await supabaseAdmin().from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 502 });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

/**
 * Strip fields the server owns. `updated_at` and `created_at` are set by the
 * database; `deleted_at` is not accepted either, because delete is a separate
 * verb now.
 */
function strip(row: Record<string, unknown>): Record<string, unknown> {
  const {
    updated_at: _u,
    created_at: _c,
    deleted_at: _d,
    ...rest
  } = row;
  return rest;
}
