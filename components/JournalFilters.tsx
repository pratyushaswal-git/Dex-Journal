'use client';

import clsx from 'clsx';
import { DEFAULT_FILTERS, type Filters, type RangeKey } from '@/lib/journal';
import { chainName } from '@/components/TradeRows';
import type { Source } from '@/lib/types';

/** Filters sheet. Every change is a local array pass — results are instant. */

function Chip({
  selected,
  onClick,
  children,
  tone,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: 'win' | 'loss';
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'flex h-chip items-center justify-center whitespace-nowrap rounded-control border px-[15px] text-sm',
        selected
          ? 'border-edge-strong bg-hairline font-medium text-ink'
          : 'border-hairline bg-input',
        !selected && tone === 'win' && 'text-win',
        !selected && tone === 'loss' && 'text-loss',
        !selected && !tone && 'text-muted',
        className
      )}
    >
      {children}
    </button>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-[9px]">
      <span className="text-[10px] uppercase tracking-[0.12em] text-faint">{label}</span>
      {children}
    </div>
  );
}

/** Design order: default 30d is left-most, then shorter, longer, all. */
const RANGES: RangeKey[] = ['30d', '7d', '90d', 'all'];

export function JournalFilters({
  filters,
  sources,
  chains,
  resultCount,
  onChange,
  onClose,
}: {
  filters: Filters;
  sources: Source[];
  chains: string[];
  resultCount: number;
  onChange: (next: Filters) => void;
  onClose: () => void;
}) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-8">
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onClose}
        className="absolute inset-0 bg-deep/70"
      />

      <div className="relative flex max-h-[85dvh] flex-col gap-5 overflow-y-auto rounded-t-sheet border-t border-hairline bg-surface md:w-full md:max-w-[420px] md:rounded-card md:border px-gutter pb-6 pt-2.5">
        <span className="h-1 w-[38px] self-center rounded-sm bg-hairline md:hidden" />

        <div className="flex items-baseline justify-between">
          <span className="text-lg font-semibold">Filters</span>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_FILTERS)}
            className="-my-3 py-3 font-mono text-xs text-muted"
          >
            reset
          </button>
        </div>

        <Group label="Range">
          <div className="flex flex-wrap gap-2">
            {RANGES.map((range) => (
              <Chip
                key={range}
                selected={filters.range === range}
                onClick={() => set({ range })}
              >
                {range === 'all' ? 'All' : range}
              </Chip>
            ))}
          </div>
        </Group>

        {chains.length > 0 && (
          <Group label="Chain">
            <div className="flex flex-wrap gap-2">
              <Chip selected={!filters.chain} onClick={() => set({ chain: null })}>
                All
              </Chip>
              {chains.map((chain) => (
                <Chip
                  key={chain}
                  selected={filters.chain === chain}
                  onClick={() => set({ chain })}
                >
                  {chainName(chain)}
                </Chip>
              ))}
            </div>
          </Group>
        )}

        <Group label="Source">
          <div className="flex flex-wrap gap-2">
            <Chip selected={!filters.sourceId} onClick={() => set({ sourceId: null })}>
              All
            </Chip>
            {sources.map((source) => (
              <Chip
                key={source.id}
                selected={filters.sourceId === source.id}
                onClick={() => set({ sourceId: source.id })}
              >
                {source.name}
              </Chip>
            ))}
          </div>
        </Group>

        <div className="grid grid-cols-2 gap-4">
          <Group label="Status">
            <div className="flex gap-2">
              {(['all', 'open', 'closed'] as const).map((status) => (
                <Chip
                  key={status}
                  selected={filters.status === status}
                  onClick={() => set({ status })}
                  className="flex-1 px-2"
                >
                  {status === 'all' ? 'All' : status === 'open' ? 'Open' : 'Closed'}
                </Chip>
              ))}
            </div>
          </Group>

          <Group label="Outcome">
            <div className="flex gap-2">
              <Chip
                selected={filters.outcome === 'win'}
                tone="win"
                onClick={() =>
                  set({ outcome: filters.outcome === 'win' ? 'all' : 'win' })
                }
                className="flex-1 px-2"
              >
                Win
              </Chip>
              <Chip
                selected={filters.outcome === 'loss'}
                tone="loss"
                onClick={() =>
                  set({ outcome: filters.outcome === 'loss' ? 'all' : 'loss' })
                }
                className="flex-1 px-2"
              >
                Loss
              </Chip>
            </div>
          </Group>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-btn-sheet shrink-0 rounded-control bg-cta-bg text-[15px] font-semibold text-cta-ink active:bg-cta-press"
        >
          Show {resultCount} {resultCount === 1 ? 'trade' : 'trades'}
        </button>
      </div>
    </div>
  );
}
