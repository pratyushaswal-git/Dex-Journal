'use client';

import { useCallback, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRouter } from 'next/navigation';
import { db } from '@/lib/db';
import { parseAddress, sameAddress } from '@/lib/address';
import { prime } from '@/lib/clipboard';
import { formatUsd } from '@/lib/format';
import {
  deleteWatchlistEntry,
  deleteWatchlistList,
  putWatchlistEntry,
  putWatchlistList,
} from '@/lib/outbox';
import { useSettings } from '@/lib/settings';
import { usePrices } from '@/lib/usePrices';
import { AppShell } from '@/components/AppShell';
import { WatchlistRow, delta } from '@/components/WatchlistRow';
import { WatchlistTabs } from '@/components/WatchlistTabs';
import { COLS, WatchlistTable } from '@/components/WatchlistTable';
import { EmptyState } from '@/components/EmptyState';
import { WatchlistRowSkeleton, WatchlistRowsSkeleton } from '@/components/Skeleton';
import { useLoading } from '@/lib/useLoading';
import type { WatchlistEntry } from '@/lib/types';

/**
 * Watchlist. Deliberately thin: ticker, chain, what it was worth when added,
 * what it is worth now, and the change since. That delta is the whole point —
 * it shows what you would have made.
 */
export default function WatchlistPage() {
  const router = useRouter();
  const settings = useSettings();
  const [expanded, setExpanded] = useState<string | null>(null);
  /** null = the All chip. */
  const [activeList, setActiveList] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const entries = useLiveQuery(
    () => db.watchlist.orderBy('updated_at').reverse().toArray(),
    [],
    undefined
  );
  const lists = useLiveQuery(
    () => db.watchlist_lists.orderBy('created_at').toArray(),
    [],
    undefined
  );

  const all = useMemo(() => entries ?? [], [entries]);
  const namedLists = useMemo(() => lists ?? [], [lists]);
  const loading = useLoading(entries);
  const defaultList = useMemo(
    () => namedLists.find((l) => l.is_default) ?? null,
    [namedLists]
  );

  // Rows written before migration 0004 have no list_id field at all, so
  // normalise undefined to null rather than letting them fall out of both
  // the counts and the filter.
  const listIdOf = (entry: WatchlistEntry) => entry.list_id ?? null;

  const list = useMemo(
    () =>
      activeList === null ? all : all.filter((e) => listIdOf(e) === activeList),
    [all, activeList]
  );

  // Shares the same 30s batched poll as open positions.
  const addresses = useMemo(() => list.map((e) => e.contract_address), [list]);
  const prices = usePrices(addresses);

  const add = useCallback(
    async (raw: string) => {
      const parsed = parseAddress(raw);
      if (!parsed) {
        setError('Not a contract address');
        return;
      }

      if (list.some((e) => sameAddress(e.contract_address, parsed.address))) {
        setError('Already on the watchlist');
        return;
      }

      setAdding(true);
      setError(null);

      const result = await prime(parsed.address);

      if (result.status !== 'ok') {
        setError(result.status === 'no_pair' ? 'No tradeable pair' : 'Lookup failed');
        setAdding(false);
        return;
      }

      const now = new Date().toISOString();
      await putWatchlistEntry({
        id: crypto.randomUUID(),
        contract_address: result.token.contractAddress,
        chain: result.token.chain,
        symbol: result.token.symbol,
        token_name: result.token.tokenName,
        added_mcap: result.token.mcap,
        added_price: result.token.price,
        // Nothing is homeless: with no chip active, it goes to the default.
        list_id: activeList ?? defaultList?.id ?? null,
        note: null,
        updated_at: now,
        deleted_at: null,
        created_at: now,
      });

      navigator.vibrate?.(15);
      setAdding(false);
      setTyping(false);
    },
    [list, activeList, defaultList]
  );

  const createList = useCallback(async (name: string) => {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await putWatchlistList({
      id,
      name,
      is_default: false,
      updated_at: now,
      deleted_at: null,
      created_at: now,
    });
    setActiveList(id);
  }, []);

  /**
   * Deleting a list keeps its entries — it ungroups them. Losing watched
   * tokens because a list was tidied away would be a bad trade.
   */
  const removeList = useCallback(
    async (id: string) => {
      // Entries fall back to the default rather than being orphaned.
      const fallback = defaultList?.id ?? null;
      for (const entry of all.filter((e) => e.list_id === id)) {
        await putWatchlistEntry({
          ...entry,
          list_id: fallback,
          updated_at: new Date().toISOString(),
        });
      }
      await deleteWatchlistList(id);
      setActiveList((current) => (current === id ? null : current));
    },
    [all, defaultList]
  );

  const paste = useCallback(async () => {
    setError(null);
    try {
      const text = await navigator.clipboard.readText();
      // Only auto-resolve when the clipboard genuinely holds an address; any
      // other text opens the field with the value prefilled, so a screenshot
      // caption or an accidental copy doesn't set a red error and stop dead.
      if (text.trim() && parseAddress(text)) {
        void add(text);
        return;
      }
      if (text.trim()) setDraft(text.trim());
    } catch {
      // Denied — same degradation as the log form.
    }
    setTyping(true);
  }, [add]);

  /**
   * What the watchlist would have returned at the default size. The whole
   * reason to keep a watchlist is to find out whether not buying was a
   * mistake, so the number is stated rather than left to be inferred.
   */
  const missed = useMemo(() => {
    const size = settings.sizePresets[0] ?? 10;
    let total = 0;
    let counted = 0;
    for (const entry of list) {
      const change = delta(entry, prices.get(entry.contract_address));
      if (change === null) continue;
      total += size * change;
      counted++;
    }
    return counted ? { total, size } : null;
  }, [list, prices, settings.sizePresets]);

  return (
    <AppShell>
      <header className="flex items-baseline justify-between border-b border-hairline px-gutter pb-3.5 pt-6 md:items-end md:px-7 md:pb-[18px]">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Watchlist</h1>
        <span className="flex items-center gap-3">
          <span className="font-mono text-[11px] text-faint">
            {loading
              ? '— watched'
              : activeList === null
                ? `${list.length} watched`
                : `${namedLists.find((l) => l.id === activeList)?.name ?? ''} · ${list.length}`}
          </span>
          {/* Desktop pulls the missed figure and the paste target up here;
              the phone keeps them at the bottom, in thumb reach. */}
          {missed && (
            <span className="hidden font-mono text-[11px] text-faint md:inline">
              missed at {formatUsd(missed.size)} each{' '}
              <span className="text-muted">{formatUsd(missed.total, { signed: true })}</span>
            </span>
          )}
          {/*
           * Header paste is now present on both widths — the bottom paste
           * target stays on mobile for thumb reach on a long list, this one
           * catches you when you're already at the top. Same 44px height
           * either way; desktop keeps the wider dashed rectangle.
           */}
          <button
            type="button"
            onClick={paste}
            disabled={adding}
            className="flex h-chip items-center rounded-control border border-dashed border-edge px-3.5 text-[13px] text-muted disabled:opacity-50 md:h-[38px] md:px-4 md:text-sm"
          >
            {adding ? 'Resolving…' : 'Paste'}
            <span className="hidden md:inline">&nbsp;to watch</span>
          </button>
        </span>
      </header>

      <WatchlistTabs
        lists={namedLists}
        selected={activeList}
        onSelect={setActiveList}
        onCreate={(name) => void createList(name)}
        onDelete={(id) => void removeList(id)}
      />

      <div className="flex-1">
        {loading ? (
          <>
            <div className="hidden md:block" aria-hidden>
              <WatchlistRowsSkeleton columns={COLS} />
            </div>
            <div className="md:hidden" aria-hidden>
              {[0, 1, 2].map((row) => (
                <WatchlistRowSkeleton key={row} />
              ))}
            </div>
          </>
        ) : list.length === 0 ? (
          /*
           * Neither of these carries an action: a paste target is already on
           * screen at both widths — bottom of the phone, beside the title on
           * desktop — and a second button for the same thing would just be a
           * second thing to read.
           */
          activeList === null ? (
            <EmptyState
              title="Nothing watched yet"
              body="Paste a contract address to track a token you didn't buy. The list keeps what it was worth then, and shows what it would have returned since."
            />
          ) : (
            <EmptyState
              title={`${namedLists.find((l) => l.id === activeList)?.name ?? 'This list'} is empty`}
              body="Anything you add while this list is selected is filed here. You can also move an entry in from another list."
            />
          )
        ) : (
          <>
          <div className="hidden overflow-x-auto md:block">
            <WatchlistTable
              entries={list}
              prices={prices}
              lists={namedLists}
              onLogTrade={(e: WatchlistEntry) =>
                router.push(`/?ca=${encodeURIComponent(e.contract_address)}`)
              }
              onRemove={(e: WatchlistEntry) => void deleteWatchlistEntry(e.id)}
              onMove={(e: WatchlistEntry, listId: string | null) =>
                void putWatchlistEntry({
                  ...e,
                  list_id: listId,
                  updated_at: new Date().toISOString(),
                })
              }
            />
          </div>

          <div className="md:hidden">
          {list.map((entry) => (
            <WatchlistRow
              key={entry.id}
              entry={entry}
              live={prices.get(entry.contract_address)}
              lists={namedLists}
              expanded={expanded === entry.id}
              onToggle={() => setExpanded(expanded === entry.id ? null : entry.id)}
              onLogTrade={(e: WatchlistEntry) =>
                // Prefills the log form: the address is already primed, so the
                // token card is in memory before the screen finishes changing.
                router.push(`/?ca=${encodeURIComponent(e.contract_address)}`)
              }
              onRemove={(e: WatchlistEntry) => void deleteWatchlistEntry(e.id)}
              onMove={(e: WatchlistEntry, listId: string | null) =>
                void putWatchlistEntry({
                  ...e,
                  list_id: listId,
                  updated_at: new Date().toISOString(),
                })
              }
            />
          ))}
          </div>
          </>
        )}

        {missed && (
          <p className="px-gutter py-[18px] font-mono text-[11px] leading-relaxed text-faint md:hidden">
            Missed on watched:{' '}
            <span className="text-muted">
              {formatUsd(missed.total, { signed: true })}
            </span>{' '}
            at {formatUsd(missed.size)} each
          </p>
        )}
      </div>

      {error && (
        <p className="px-gutter pb-2 text-center font-mono text-[11px] text-warn">
          {error}
        </p>
      )}

      <div className="px-gutter pb-3.5 md:hidden">
        {typing ? (
          /*
           * A phone keyboard has no Escape, so the fallback needs a visible
           * cancel or the user is trapped after a bad paste. Auto-resolve on
           * a valid address is still the fast path; Add covers everything the
           * fast path can't reach.
           */
          <div className="flex flex-col gap-2">
            <input
              autoFocus
              type="text"
              spellCheck={false}
              value={draft}
              placeholder="Paste contract address"
              aria-label="Contract address"
              onChange={(event) => {
                const value = event.target.value;
                setDraft(value);
                if (parseAddress(value.trim())) void add(value.trim());
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setTyping(false);
                  setDraft('');
                }
                if (event.key === 'Enter' && draft.trim()) void add(draft.trim());
              }}
              className="h-row w-full rounded-field border border-hairline bg-surface px-4 font-mono text-[13px] text-ink outline-none placeholder:text-faint focus:border-focus focus:shadow-focus"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setTyping(false);
                  setDraft('');
                  setError(null);
                }}
                className="h-chip flex-1 rounded-control border border-hairline bg-input text-sm font-medium text-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => draft.trim() && void add(draft.trim())}
                disabled={!draft.trim() || adding}
                className="h-chip flex-[2] rounded-control bg-cta-bg text-sm font-semibold text-cta-ink active:bg-cta-press disabled:bg-input disabled:text-faint"
              >
                {adding ? 'Resolving…' : 'Add'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={paste}
            disabled={adding}
            className="h-row w-full rounded-field border border-dashed border-edge bg-sunken text-[15px] font-medium disabled:text-faint"
          >
            {adding ? 'Resolving…' : 'Paste to watch'}
          </button>
        )}
      </div>

    </AppShell>
  );
}
