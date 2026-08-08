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
import { TradeCard, TradeTable } from '@/components/TradeRows';
import { TradeDetail } from '@/components/TradeDetail';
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

  // The strip always shows the unfiltered 30 days — it is how you navigate to
  // a day, so filtering it by the current day would collapse it to one bar.
  const days = useMemo(
    () => dailyPnl(all, settings.timezone, settings.rolloverHour, 30),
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
          className="font-mono text-sm text-muted"
        >
          filters{activeCount > 0 ? ` · ${activeCount}` : ''}
        </button>
      </header>

      <DayPnlStrip
        days={days}
        selected={filters.day}
        onSelect={(day) => updateFilters({ ...filters, day })}
      />

      <div className="grid grid-cols-4 gap-2 border-b border-hairline bg-sunken px-gutter py-3 font-mono tabular-nums md:px-7">
        {[
          ['Trades', String(summary.count), ''],
          ['Win rate', formatPercent(summary.winRate), ''],
          [
            'P&L',
            formatUsd(summary.netPnl, { signed: summary.netPnl !== 0 }),
            summary.netPnl > 0 ? 'text-win' : summary.netPnl < 0 ? 'text-loss' : '',
          ],
          [
            'Avg mult',
            summary.avgMultiple === null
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
        {filtered.length === 0 ? (
          <p className="px-gutter py-10 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
            {all.length === 0 ? 'no trades yet' : 'nothing matches these filters'}
          </p>
        ) : (
          <>
            {/* Mobile: stacked cards, grouped by trading day. */}
            <div className="md:hidden">
              {groups.map((group) => (
                <section key={group.day}>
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
