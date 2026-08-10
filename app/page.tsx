'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseAddress, sameAddress } from '@/lib/address';
import { formatUsd, formatPercent } from '@/lib/format';
import { summarise, todaysTrades } from '@/lib/metrics';
import { useSettings } from '@/lib/settings';
import { usePrices } from '@/lib/usePrices';
import {
  useSources,
  useTrades,
  useWatchlistLists,
  useWatchlistMutations,
} from '@/lib/resources';
import { AppShell } from '@/components/AppShell';
import { QuickLogForm } from '@/components/QuickLogForm';
import { OpenPositions } from '@/components/OpenPositions';
import dynamic from 'next/dynamic';
import type { Trade } from '@/lib/types';
import clsx from 'clsx';

/**
 * Neither of these is on the path to logging a trade — the close sheet needs a
 * tap on an open row, backfill needs a tap on the idle hint. Keeping them off
 * the log screen's first load is the same reasoning that keeps Insights off it.
 */
const CloseSheet = dynamic(() =>
  import('@/components/CloseSheet').then((m) => m.CloseSheet)
);
const ManualEntry = dynamic(() =>
  import('@/components/ManualEntry').then((m) => m.ManualEntry)
);
/**
 * The desktop second column — live rows plus "Closed today". A phone renders
 * none of it, so there is no reason for a phone to download it.
 */
const DesktopPositions = dynamic(() =>
  import('@/components/DesktopPositions').then((m) => m.DesktopPositions)
);

/**
 * Quick Log.
 *
 * Everything interactive sits below the one-third line, thumb-reachable. The
 * header computes from IndexedDB, so it renders on first paint with no fetch.
 */
export default function QuickLog() {
  const settings = useSettings();
  const [formActive, setFormActive] = useState(false);
  const [closing, setClosing] = useState<Trade | null>(null);
  /** null = live path; a string (possibly empty) = backfill mode. */
  const [manualAddress, setManualAddress] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<string | null>(null);

  // Arriving from the watchlist's "Log trade". Read directly rather than via
  // useSearchParams, which would cost this route its static prerender.
  useEffect(() => {
    const ca = new URLSearchParams(window.location.search).get('ca');
    if (!ca) return;
    setPrefill(ca);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const { trades, isLoading: tradesLoading } = useTrades();
  const { sources: allSources } = useSources();
  const { lists: watchlistLists } = useWatchlistLists();
  const { create: createWatchlistEntry } = useWatchlistMutations();

  const addToWatchlist = useCallback(
    async (address: string) => {
      const now = new Date().toISOString();
      const defaultList = watchlistLists?.find((l) => l.is_default) ?? null;
      await createWatchlistEntry({
        id: crypto.randomUUID(),
        contract_address: address,
        chain: parseAddress(address)?.kind === 'evm' ? 'bsc' : 'solana',
        symbol: null,
        token_name: null,
        // No pool means no figures to record; the row shows a dash until one
        // exists, which is the honest state rather than a fabricated zero.
        added_mcap: null,
        added_price: null,
        // The log screen has no notion of an active list, so it files under
        // the default rather than leaving the entry homeless.
        list_id: defaultList?.id ?? null,
        note: null,
        updated_at: now,
        deleted_at: null,
        created_at: now,
      });
      navigator.vibrate?.(15);
    },
    [watchlistLists, createWatchlistEntry]
  );

  const all = useMemo(() => trades ?? [], [trades]);
  const sources = useMemo(
    () => (allSources ?? []).filter((s) => s.active !== false),
    [allSources]
  );
  // The header states today's figures as fact, so it must not state them
  // before the read has happened — "$0" and "not read yet" are different.
  const loading = tradesLoading;

  const today = useMemo(
    () => summarise(todaysTrades(all, settings.timezone, settings.rolloverHour)),
    [all, settings.timezone, settings.rolloverHour]
  );

  const open = useMemo(
    () =>
      all
        .filter((t) => t.status === 'open')
        .sort((a, b) => b.entry_at.localeCompare(a.entry_at)),
    [all]
  );

  /**
   * Open count and deployed capital are facts about *now*, not about today.
   * `summarise(todaysTrades(…))` counts only positions entered since the
   * rollover, so three positions held overnight rendered as "0 open · $0
   * deployed" directly above a list headed "OPEN · 3". Overnight holds are
   * expected — the row even tints its hold time to say so.
   */
  const deployedUsd = useMemo(
    () => open.reduce((sum, trade) => sum + trade.size_usd, 0),
    [open]
  );

  // One batched poll covers every open position. Closed trades are never
  // polled — they don't change.
  const openAddresses = useMemo(
    () => open.map((t) => t.contract_address),
    [open]
  );
  const prices = usePrices(openAddresses);

  // Desktop has the room for a "Closed today" block the phone doesn't.
  const settledToday = useMemo(
    () =>
      todaysTrades(all, settings.timezone, settings.rolloverHour)
        .filter((t) => t.status !== 'open')
        .sort((a, b) => (b.exit_at ?? '').localeCompare(a.exit_at ?? '')),
    [all, settings.timezone, settings.rolloverHour]
  );

  const findOpenPosition = useCallback(
    (contractAddress: string) =>
      all.find(
        (t) => t.status === 'open' && sameAddress(t.contract_address, contractAddress)
      ),
    [all]
  );

  // Backfill takes the whole screen — it is a different task, not a variant of
  // the log form, and the design gives it its own header.
  if (manualAddress !== null) {
    // Inside the shell, so desktop keeps its sidebar rather than dropping the
    // user into a screen with no way out but Cancel. hideNav suppresses the
    // mobile bottom bar for this mode only — tapping `Log` mid-entry silently
    // discarded what was typed. Desktop keeps the sidebar via SideNav.
    return (
      <AppShell hideNav>
        <ManualEntry
          sources={sources ?? []}
          initialAddress={manualAddress || undefined}
          onCancel={() => setManualAddress(null)}
          onSaved={() => setManualAddress(null)}
        />
      </AppShell>
    );
  }

  const pnlTone = clsx(
    today.netPnl > 0 ? 'text-win' : today.netPnl < 0 ? 'text-loss' : 'text-muted'
  );

  return (
    // One viewport, no page scroll: the form stays where the thumb expects it
    // and the positions list scrolls inside its own block.
    <AppShell fill>
      {/* ---- header: today at a glance ---- */}
      <header className="flex items-start justify-between px-gutter pb-0 pt-6 md:items-end md:border-b md:border-hairline md:px-7 md:pb-[18px] md:pt-6">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">New trade</h1>

        {/* Mobile shows today's P&L alone; desktop has room for deployed too. */}
        <span className="flex items-end gap-[34px] font-mono tabular-nums">
          <span className="hidden flex-col items-end gap-1 md:flex">
            <span className="font-sans text-[9px] uppercase tracking-[0.14em] text-faint">
              Deployed
            </span>
            <span className="text-base">
              {loading ? '—' : formatUsd(deployedUsd)}
            </span>
          </span>
          <span className="flex flex-col items-end gap-[3px] md:gap-1">
            <span className="font-sans text-[9px] uppercase tracking-[0.16em] text-faint md:tracking-[0.14em]">
              Today
            </span>
            <span className={clsx('text-lg md:text-xl', loading ? 'text-faint' : pnlTone)}>
              {loading ? '—' : formatUsd(today.netPnl, { signed: today.netPnl !== 0 })}
            </span>
          </span>
        </span>
      </header>

      {/* ---- desktop: form left at 520px, positions right ---- */}
      <div className="hidden min-h-0 flex-1 md:flex">
        <div className="flex w-[520px] shrink-0 flex-col gap-[18px] overflow-y-auto border-r border-hairline p-7">
          <QuickLogForm
            sources={sources ?? []}
            sizePresets={settings.sizePresets}
            findOpenPosition={findOpenPosition}
            onManual={(address) => setManualAddress(address ?? '')}
            initialAddress={prefill}
            onAddToWatchlist={(address) => void addToWatchlist(address)}
            livePrice={(ca) => prices.get(ca)?.price}
            layout="desktop"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <DesktopPositions
            open={open}
            settledToday={settledToday}
            prices={prices}
            sources={sources ?? []}
            loading={loading}
            onClose={setClosing}
          />
        </div>
      </div>

      {/* ---- mobile ---- */}
      <div className="flex min-h-0 flex-1 flex-col md:hidden">

      {/*
       * Today's figures belong with the header, not floating in the middle of
       * the screen. They used to be a `flex-1 justify-center` block, which on
       * a 812px phone parked them in a void: ~120px of nothing above, ~150px
       * below, while the open positions were squeezed against the nav. They
       * now sit directly under the title, and the slack goes to the spacer
       * below — which yields it to the positions list as that grows.
       */}
      {/*
       * Four stat tiles on --sunken with the same shape the Journal's summary
       * bar uses — one label, one figure per tile, mono figures with tabular
       * nums so they align. The two-line caption strip read as prose; this
       * reads as structured data, which is what it is. Deployed lives on the
       * OPEN header's right side already, so it isn't duplicated here.
       */}
      {!formActive && (
        <div className="mt-4 grid grid-cols-4 gap-2 border-y border-hairline bg-sunken px-gutter py-3 font-mono tabular-nums">
          {(() => {
            const avg = today.avgMultiple;
            const tiles: [string, string][] = [
              ['Logged', loading ? '—' : String(today.count)],
              ['Open', loading ? '—' : String(open.length)],
              ['Win', loading ? '—' : formatPercent(today.winRate)],
              [
                'Avg mult',
                loading || avg === null
                  ? '—'
                  : `${avg >= 1 ? '+' : '−'}${avg.toFixed(2)}x`,
              ],
            ];
            return tiles.map(([label, value]) => (
              <span key={label} className="flex flex-col gap-[5px]">
                <span className="font-sans text-[9px] uppercase tracking-[0.1em] text-faint">
                  {label}
                </span>
                <span className="text-sm text-ink">{value}</span>
              </span>
            ));
          })()}
        </div>
      )}

      {/*
       * The one flexible gap. It keeps the form in the lower half of an empty
       * screen — the design's "everything interactive below the one-third
       * line" — and collapses to nothing once there are enough open positions
       * to want the room.
       */}
      {/*
       * Information first, action second. Open positions sit directly under
       * today's stats — the eye lands on the numbers, then the list they
       * describe. The paste target is pinned near the thumb, above the nav,
       * so the phone's natural affordance still holds.
       *
       * The flexible gap lives *between* the list and the form, not between
       * the header and the form: with three positions and a form there was
       * ~300px of void in the middle of the screen, and the OPEN section
       * was crushed against the nav. This puts the void where nothing needs
       * it — under the last visible row, on top of the form — and lets both
       * blocks breathe.
       */}
      {!formActive && (
        <OpenPositions
          trades={open}
          prices={prices}
          sources={sources ?? []}
          timezone={settings.timezone}
          rolloverHour={settings.rolloverHour}
          deployedUsd={deployedUsd}
          onClose={setClosing}
        />
      )}

      <div className="min-h-[24px] flex-1" />

      <div className="shrink-0 px-gutter pb-6">
        <QuickLogForm
          sources={sources ?? []}
          sizePresets={settings.sizePresets}
          findOpenPosition={findOpenPosition}
          onActiveChange={setFormActive}
          onManual={(address) => setManualAddress(address ?? '')}
          initialAddress={prefill}
          onAddToWatchlist={(address) => void addToWatchlist(address)}
          livePrice={(ca) => prices.get(ca)?.price}
        />
      </div>

      </div>

      {closing && (
        <CloseSheet
          trade={closing}
          live={prices.get(closing.contract_address)}
          sourceName={sources?.find((s) => s.id === closing.source_id)?.name ?? ''}
          onDone={() => setClosing(null)}
        />
      )}
    </AppShell>
  );
}
