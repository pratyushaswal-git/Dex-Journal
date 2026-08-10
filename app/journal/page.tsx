'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import clsx from 'clsx';
import { db } from '@/lib/db';
import { formatPercent, formatUsd } from '@/lib/format';
import { summarise } from '@/lib/metrics';
import { useSettings } from '@/lib/settings';
import {
  applyFilters,
  countActiveFilters,
  dailyPnl,
  DEFAULT_FILTERS,
  filtersFromParams,
  filtersToParams,
  formatDayHeading,
  groupByDay,
  type Filters,
} from '@/lib/journal';
import { AppShell } from '@/components/AppShell';
import { DayPnlStrip } from '@/components/DayPnlStrip';
import { JournalFilters } from '@/components/JournalFilters';
import { COLUMNS, TradeCard, TradeTable } from '@/components/TradeRows';
import { TradeDetail } from '@/components/TradeDetail';
import { EmptyState } from '@/components/EmptyState';
import { JournalSkeleton, TradeRowsSkeleton } from '@/components/Skeleton';
import { useLoading } from '@/lib/useLoading';
import type { Trade } from '@/lib/types';

/**
 * Journal.
 *
 * Everything here reads from IndexedDB. Filters and date-range changes are
 * local array operations — no query, no spinner, no loading state.
 */
export default function JournalPage() {
  const settings = useSettings();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [detail, setDetail] = useState<Trade | null>(null);

  const trades = useLiveQuery(() => db.trades.toArray(), [], undefined);
  const sources = useLiveQuery(() => db.sources.toArray(), [], undefined);
  const all = useMemo(() => trades ?? [], [trades]);
  // undefined means "not read yet", [] means "there are none" — the summary
  // bar and the list below say different things for each.
  const loading = useLoading(trades);

  // Read filter state out of the URL on mount. Done here rather than with
  // useSearchParams, which would force a Suspense bailout and drop the page
  // out of static prerendering.
  useEffect(() => {
    setFilters(filtersFromParams(new URLSearchParams(window.location.search)));
  }, []);

  // Persist filter state in the URL so a filtered view is shareable and
  // survives a reload. replaceState keeps it out of the back stack — the back
  // button should leave the journal, not step through filter changes.
  const updateFilters = useCallback((next: Filters) => {
    setFilters(next);
    const params = filtersToParams(next);
    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      query ? `${window.location.pathname}?${query}` : window.location.pathname
    );
  }, []);

  const filtered = useMemo(
    () => applyFilters(all, filters, settings.timezone, settings.rolloverHour),
    [all, filters, settings.timezone, settings.rolloverHour]
  );

  const summary = useMemo(() => summarise(filtered), [filtered]);
  const groups = useMemo(
    () => groupByDay(filtered, settings.timezone, settings.rolloverHour),
    [filtered, settings.timezone, settings.rolloverHour]
  );

  // The strip always shows unfiltered days — it is how you navigate to a day,
  // so filtering it by the current day would collapse it to one bar. 7 days
  // is enough to see the shape of a week at a glance without needing to
  // scroll; longer histories live in the Journal itself.
  const days = useMemo(
    () => dailyPnl(all, settings.timezone, settings.rolloverHour, 7),
    [all, settings.timezone, settings.rolloverHour]
  );

  const chains = useMemo(
    () => [...new Set(all.map((t) => t.chain))].sort(),
    [all]
  );

  const activeCount = countActiveFilters(filters);

  return (
    <AppShell>
      <header className="flex items-center justify-between px-gutter pb-2 pt-6 md:items-end md:border-b md:border-hairline md:px-7 md:pb-[18px]">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Journal</h1>
        <button
          type="button"
          onClick={() => setShowFilters(true)}
          className="-my-3 -mr-3 py-3 pl-3 pr-3 font-mono text-xs text-muted"
        >
          filters{activeCount > 0 ? ` · ${activeCount}` : ''}
        </button>
      </header>

      {/*
       * While loading, the strip is a flat axis of zeros — which would read as
       * "no P&L on any of these days" rather than "not read yet". Dimming it
       * and taking it out of reach says the second thing without building a
       * second version of the chart.
       */}
      <div
        aria-hidden={loading || undefined}
        className={clsx(loading && 'pointer-events-none opacity-40')}
      >
        <DayPnlStrip
          days={days}
          selected={filters.day}
          onSelect={(day) => updateFilters({ ...filters, day })}
        />
      </div>

      <div className="grid grid-cols-4 gap-2 border-b border-hairline bg-sunken px-gutter py-3 font-mono tabular-nums md:px-7">
        {/*
         * While loading these are dashes, not zeros. A summary bar reading
         * "0 trades · P&L $0" is a claim about the data, and it would be wrong
         * for as long as the read takes.
         */}
        {[
          ['Trades', loading ? '—' : String(summary.count), ''],
          ['Win rate', loading ? '—' : formatPercent(summary.winRate), ''],
          [
            'P&L',
            loading ? '—' : formatUsd(summary.netPnl, { signed: summary.netPnl !== 0 }),
            loading
              ? ''
              : summary.netPnl > 0
                ? 'text-win'
                : summary.netPnl < 0
                  ? 'text-loss'
                  : '',
          ],
          [
            'Avg mult',
            loading || summary.avgMultiple === null
              ? '—'
              : `${summary.avgMultiple >= 1 ? '+' : '−'}${summary.avgMultiple.toFixed(2)}x`,
            '',
          ],
        ].map(([label, value, tone]) => (
          <span key={label} className="flex flex-col gap-[5px]">
            <span className="font-sans text-[9px] uppercase tracking-[0.1em] text-faint">
              {label}
            </span>
            <span className={clsx('text-[15px]', tone)}>{value}</span>
          </span>
        ))}
      </div>

      <div className="flex-1">
        {loading ? (
          <>
            <div className="md:hidden">
              <JournalSkeleton />
            </div>
            <div className="hidden px-7 pt-2 md:block" aria-hidden>
              <div className="min-w-[890px]">
                <div
                  style={{ gridTemplateColumns: COLUMNS }}
                  className="grid h-[34px] items-center border-b border-hairline text-[10px] uppercase tracking-[0.1em] text-faint"
                >
                  {['Date · time', 'Ticker', 'Chain', 'Source'].map((head) => (
                    <span key={head}>{head}</span>
                  ))}
                  {['Size', 'Entry', 'Exit', 'Multiple', 'P&L', 'Held'].map((head) => (
                    <span key={head} className="text-right">
                      {head}
                    </span>
                  ))}
                </div>
                <TradeRowsSkeleton columns={COLUMNS} />
              </div>
            </div>
          </>
        ) : filtered.length === 0 ? (
          all.length === 0 ? (
            <EmptyState
              title="No trades yet"
              body="Every trade you log lands here, grouped by trading day, with a P&L bar for each."
              action={{ label: 'log a trade →', href: '/' }}
            />
          ) : (
            <EmptyState
              title="Nothing matches these filters"
              body={`${all.length} ${all.length === 1 ? 'trade is' : 'trades are'} hidden by the ${activeCount} ${activeCount === 1 ? 'filter' : 'filters'} you have on.`}
              action={{
                label: 'clear filters',
                onClick: () => updateFilters(DEFAULT_FILTERS),
              }}
            />
          )
        ) : (
          <>
            {/* Mobile: stacked cards, grouped by trading day. */}
            <div className="md:hidden">
              {groups.map((group, index) => (
                <section key={group.day} className={index > 0 ? 'border-t border-hairline' : undefined}>
                  <h2 className="px-gutter pb-1.5 pt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
                    {formatDayHeading(group.day)}
                  </h2>
                  {group.trades.map((trade) => (
                    <TradeCard
                      key={trade.id}
                      trade={trade}
                      sources={sources ?? []}
                      timeZone={settings.timezone}
                      onOpen={setDetail}
                    />
                  ))}
                </section>
              ))}
            </div>

            {/* Desktop: the full table. Never horizontally scrolling on a phone. */}
            <div className="hidden overflow-x-auto px-7 pt-2 md:block">
              <TradeTable
                trades={filtered}
                sources={sources ?? []}
                timeZone={settings.timezone}
                onOpen={setDetail}
              />
            </div>
          </>
        )}
      </div>

      {showFilters && (
        <JournalFilters
          filters={filters}
          sources={sources ?? []}
          chains={chains}
          resultCount={filtered.length}
          onChange={updateFilters}
          onClose={() => setShowFilters(false)}
        />
      )}

      {detail && (
        <TradeDetail
          // Re-read from the live list so an inline edit is reflected here.
          trade={all.find((t) => t.id === detail.id) ?? detail}
          sources={sources ?? []}
          timeZone={settings.timezone}
          onClose={() => setDetail(null)}
        />
      )}
    </AppShell>
  );
}
