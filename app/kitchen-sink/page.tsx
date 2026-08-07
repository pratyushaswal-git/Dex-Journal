'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { Multiple, type MultipleSize } from '@/components/Multiple';
import { useTheme } from '@/components/ThemeProvider';
import type { ThemeChoice } from '@/lib/theme';

/**
 * Throwaway verification surface for Build Order step 2–3. Not a real screen,
 * not linked from anywhere. Delete once Quick Log lands.
 */

const THEME_OPTIONS: ThemeChoice[] = ['system', 'light', 'dark'];

const ALL_SIZES: MultipleSize[] = [
  'hero',
  'detail',
  'lead',
  'card',
  'compute',
  'row',
  'table',
  'chip',
];

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
      {children}
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function KitchenSink() {
  const { choice, resolved, setChoice } = useTheme();
  const [selectedPreset, setSelectedPreset] = useState('$30');

  return (
    <main className="min-h-screen bg-page px-gutter py-10">
      <div className="mx-auto flex max-w-[760px] flex-col gap-12">
        <header className="flex flex-col gap-2 border-b border-hairline pb-5">
          <Label>Kitchen sink · tokens, both themes</Label>
          <h1 className="text-[28px] font-semibold leading-none tracking-[-0.02em]">
            DEX Journal
          </h1>
        </header>

        <Section title="Theme">
          <div className="flex gap-2">
            {THEME_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setChoice(option)}
                className={clsx(
                  'h-chip rounded-control border px-4 text-sm capitalize transition',
                  choice === option
                    ? 'border-edge-strong bg-hairline text-ink'
                    : 'border-hairline bg-surface text-muted'
                )}
              >
                {option}
              </button>
            ))}
          </div>
          <p className="font-mono text-[11px] text-faint">
            choice {choice} · resolves to {resolved}
          </p>
        </Section>

        <Section title="Token card">
          <div className="rounded-card border border-hairline bg-surface p-4">
            <div className="flex items-center gap-[14px]">
              <div className="flex h-10 w-10 items-center justify-center rounded-control border border-hairline bg-input font-mono text-[15px] font-semibold">
                W
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-semibold tracking-[0.03em]">WIF</span>
                  <span className="truncate text-[13px] text-muted">dogwifhat</span>
                </div>
                <div className="font-mono text-[11px] text-faint">
                  Solana · Raydium · EKpQ…jNsY
                </div>
              </div>
              <div className="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-win-edge text-xs text-win">
                ✓
              </div>
            </div>
            <div className="my-4 h-px bg-hairline" />
            <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
              {[
                ['Entry mcap', '214K'],
                ['Price', '$0.000214'],
                ['Liquidity', '84K'],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col gap-1.5">
                  <span className="font-sans text-[10px] uppercase tracking-[0.1em] text-faint">
                    {label}
                  </span>
                  <span className="text-base">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        <Section title="Input · 52px">
          <label className="flex h-row items-center gap-1.5 rounded-field border border-hairline bg-input px-4 font-mono tabular-nums focus-within:border-focus focus-within:shadow-focus">
            <span className="text-[19px] text-muted">$</span>
            <input
              type="text"
              inputMode="numeric"
              defaultValue="250"
              aria-label="Size in USD"
              className="w-full bg-transparent text-[19px] text-ink outline-none"
            />
          </label>
          <p className="font-mono text-[11px] text-faint">
            tab to it — the focus ring is the only blue in the app
          </p>
        </Section>

        <Section title="Chips · 44px">
          <div className="flex gap-2">
            {['$10', '$20', '$30', '$50'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSelectedPreset(preset)}
                className={clsx(
                  'h-chip rounded-control border px-5 font-mono text-sm transition',
                  selectedPreset === preset
                    ? 'border-edge-strong bg-hairline text-ink'
                    : 'border-hairline bg-surface text-muted'
                )}
              >
                {preset}
              </button>
            ))}
            <span className="flex h-chip items-center rounded-control border border-dashed border-edge px-3.5 text-sm text-faint">
              + new
            </span>
          </div>
        </Section>

        <Section title="Buttons · 46px primary">
          <div className="flex max-w-[320px] flex-col gap-2.5">
            <button className="h-btn rounded-control bg-cta-bg text-[15px] font-semibold text-cta-ink active:bg-cta-press">
              Log entry
            </button>
            <button className="h-btn rounded-control border border-hairline bg-input text-[15px] font-medium">
              Manual entry
            </button>
            <button className="h-btn rounded-control border border-loss-edge text-[15px] font-medium text-loss">
              Rugged
            </button>
          </div>
        </Section>

        <Section title="Money · the only saturated colour">
          <div className="flex items-baseline gap-8 font-mono tabular-nums">
            <span className="text-[24px] text-win">+$1,349</span>
            <span className="text-[17px] text-win">+$412</span>
            <span className="text-sm text-loss">−$100</span>
            <span className="text-sm">$30</span>
          </div>
        </Section>

        <Section title="Multiple · the three named sizes">
          <div className="flex flex-wrap items-end gap-10">
            <div className="flex flex-col gap-2.5">
              <Label>hero 56/28</Label>
              <Multiple value={2.29} size="hero" />
            </div>
            <div className="flex flex-col gap-2.5">
              <Label>lead 28/15</Label>
              <Multiple value={0.33} size="lead" />
            </div>
            <div className="flex flex-col gap-2.5">
              <Label>chip 11/9</Label>
              <Multiple value={2.27} size="chip" />
            </div>
          </div>
        </Section>

        <Section title="Multiple · full scale">
          <div className="flex flex-wrap items-end gap-8">
            {ALL_SIZES.map((size) => (
              <div key={size} className="flex flex-col gap-2.5">
                <Label>{size}</Label>
                <Multiple value={size === 'card' || size === 'table' ? 0.26 : 2.26} size={size} />
              </div>
            ))}
          </div>
        </Section>

        <Section title="Column alignment · sign column, decimal aligned">
          <div className="flex flex-col items-start gap-2">
            {[2.29, 0.33, 2.27, 12.4].map((value, index) => (
              <Multiple key={index} value={value} size="lead" />
            ))}
            <Multiple value={0} size="lead" rugged />
          </div>
          <p className="max-w-[420px] text-[13px] leading-relaxed text-muted">
            A rugged trade closes to grey, not red — the loss is already counted in
            the day&apos;s P&amp;L, and a red row in the ledger would double-report it.
          </p>
        </Section>

        <Section title="Surfaces">
          <div className="grid grid-cols-3 gap-3 font-mono text-[11px] text-faint">
            {[
              ['page', 'bg-page'],
              ['deep', 'bg-deep'],
              ['surface', 'bg-surface'],
              ['input', 'bg-input'],
              ['sunken', 'bg-sunken'],
              ['hairline', 'bg-hairline'],
            ].map(([name, className]) => (
              <div key={name} className="flex flex-col gap-2">
                <div
                  className={clsx('h-16 rounded-meta border border-hairline', className)}
                />
                <span>{name}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </main>
  );
}
