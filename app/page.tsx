'use client';

import { useCallback, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { sameAddress } from '@/lib/address';
import { formatDuration, formatMcap, formatUsd, formatPercent } from '@/lib/format';
import { holdMins, isOvernight, summarise, todaysTrades } from '@/lib/metrics';
import { useSettings } from '@/lib/settings';
import { BottomNav } from '@/components/BottomNav';
import { QuickLogForm } from '@/components/QuickLogForm';
import clsx from 'clsx';

/**
 * Quick Log.
 *
 * Everything interactive sits below the one-third line, thumb-reachable. The
 * header computes from IndexedDB, so it renders on first paint with no fetch.
 */
export default function QuickLog() {
  const settings = useSettings();
  const [formActive, setFormActive] = useState(false);

  const trades = useLiveQuery(() => db.trades.toArray(), [], undefined);
  const sources = useLiveQuery(
    () => db.sources.filter((s) => s.active !== false).toArray(),
    [],
    undefined
  );

  const all = useMemo(() => trades ?? [], [trades]);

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

  const findOpenPosition = useCallback(
    (contractAddress: string) =>
      all.find(
        (t) => t.status === 'open' && sameAddress(t.contract_address, contractAddress)
      ),
    [all]
  );

  return (
    <div className="flex min-h-[100dvh] flex-col bg-page">
      {/* ---- header: today at a glance ---- */}
      <header className="flex items-start justify-between px-gutter pb-0 pt-6">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">New trade</h1>
        <span className="flex flex-col items-end gap-[3px]">
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-faint">
            today
          </span>
          <span
            className={clsx(
              'font-mono text-lg tabular-nums',
              today.netPnl > 0 ? 'text-win' : today.netPnl < 0 ? 'text-loss' : 'text-muted'
            )}
          >
            {formatUsd(today.netPnl, { signed: today.netPnl !== 0 })}
          </span>
        </span>
      </header>

      {!formActive && (
        <div className="flex flex-1 flex-col justify-center px-gutter">
          <div className="flex flex-col gap-2.5 opacity-85">
            <div className="flex justify-between border-b border-rule pb-[9px] font-mono text-xs tabular-nums text-faint">
              <span>{today.count} logged today</span>
              <span>
                {today.openCount} open · {formatUsd(today.deployedUsd)} deployed
              </span>
            </div>
            <div className="flex justify-between font-mono text-xs tabular-nums text-faint">
              <span>win rate {formatPercent(today.winRate)}</span>
              <span>
                avg{' '}
                {today.avgMultiple === null
                  ? '—'
                  : `${today.avgMultiple >= 1 ? '+' : '−'}${today.avgMultiple.toFixed(2)}x`}
              </span>
            </div>
          </div>
        </div>
      )}

      {formActive && <div className="flex-1" />}

      {/* ---- the form ---- */}
      <div className="px-gutter pb-3.5">
        <QuickLogForm
          sources={sources ?? []}
          sizePresets={settings.sizePresets}
          findOpenPosition={findOpenPosition}
          onActiveChange={setFormActive}
        />
      </div>

      {/* ---- open positions ---- */}
      {!formActive && open.length > 0 && (
        <section className="flex flex-col gap-0.5 border-t border-hairline px-gutter pb-1 pt-3">
          <div className="flex items-baseline justify-between pb-1.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
              Open · {open.length}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-faint">
              {formatUsd(today.deployedUsd)}
            </span>
          </div>

          {open.map((trade) => {
            const held = holdMins(trade);
            const overnight = isOvernight(
              trade,
              settings.timezone,
              settings.rolloverHour
            );

            return (
              <div
                key={trade.id}
                className="flex h-row items-center justify-between border-t border-rule"
              >
                <span className="flex flex-col gap-1">
                  <span className="text-sm font-semibold tracking-[0.03em]">
                    {trade.symbol}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-faint">
                    {formatMcap(trade.entry_mcap)} ·{' '}
                    <span className={overnight ? 'text-warn' : undefined}>
                      {formatDuration(held)}
                    </span>
                  </span>
                </span>

                <span className="flex flex-col items-end gap-[3px]">
                  {/* Live mcap and the running multiple arrive with the 30s
                      batched poll at Build Order step 9. */}
                  <span className="font-mono text-[11px] tabular-nums text-faint">
                    {formatUsd(trade.size_usd)}
                  </span>
                  <span className="font-mono text-[10px] text-faint">
                    {sources?.find((s) => s.id === trade.source_id)?.name ?? ''}
                  </span>
                </span>
              </div>
            );
          })}
        </section>
      )}

      <BottomNav />
    </div>
  );
}
