'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import clsx from 'clsx';
import { db } from '@/lib/db';
import { tzOffset } from '@/lib/format';
import { DEFAULT_SETTINGS, saveSettings, useSettings } from '@/lib/settings';
import { forceResync, subscribeToSync, sync, type SyncState } from '@/lib/sync';
import { retryDead } from '@/lib/outbox';
import { useTheme } from '@/components/ThemeProvider';
import { AppShell } from '@/components/AppShell';
import { Caption, Row, RowValue, Section } from '@/components/settings/Rows';
import { SourcesSection } from '@/components/settings/SourcesSection';
import { useLoading } from '@/lib/useLoading';
import type { ThemeChoice } from '@/lib/theme';

/**
 * Settings. Hairline rows that scroll — no cards, no panels.
 *
 * Everything here writes to the local `meta` store and takes effect on the
 * next render; nothing needs a reload.
 */

/** Enough zones to cover where this actually gets used, not a full IANA list. */
const TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];

function offsetLabel(timeZone: string): string {
  const offset = tzOffset(timeZone);
  return offset ? `${offset} · ${timeZone.split('/').pop()?.replace(/_/g, ' ')}` : timeZone;
}

export default function SettingsPage() {
  const settings = useSettings();
  const { choice, resolved, setChoice } = useTheme();
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [editingPreset, setEditingPreset] = useState<number | null>(null);
  const [presetDraft, setPresetDraft] = useState('');
  const [confirmResync, setConfirmResync] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNext, setPinNext] = useState('');
  const [pinState, setPinState] = useState<'idle' | 'saving' | 'done' | string>('idle');

  const sources = useLiveQuery(
    () => db.sources.orderBy('name').toArray(),
    [],
    undefined
  );
  const trades = useLiveQuery(() => db.trades.toArray(), [], undefined);
  const sourcesLoading = useLoading(sources);

  useEffect(() => subscribeToSync(setSyncState), []);

  const orderedSources = useMemo(() => {
    // Self first, then the callers, then anything archived.
    return [...(sources ?? [])].sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'self' ? -1 : 1;
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [sources]);

  const changePin = async () => {
    setPinState('saving');
    try {
      const response = await fetch('/api/pin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ current: pinCurrent, next: pinNext }),
      });
      const body = await response.json().catch(() => ({}));

      if (response.ok) {
        setPinState('done');
        setPinCurrent('');
        setPinNext('');
        setTimeout(() => {
          setPinOpen(false);
          setPinState('idle');
        }, 1400);
      } else {
        setPinState(body.error ?? 'Could not change the PIN');
      }
    } catch {
      setPinState('No connection');
    }
  };

  const savePreset = async (index: number) => {
    const value = Number(presetDraft);
    if (Number.isFinite(value) && value > 0) {
      const next = [...settings.sizePresets];
      next[index] = Math.round(value);
      await saveSettings({ sizePresets: next });
    }
    setEditingPreset(null);
  };

  return (
    <AppShell>
      <header className="border-b border-hairline px-gutter pb-3.5 pt-6 md:px-7 md:pb-[18px]">
        <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Settings</h1>
      </header>

      {/*
       * Desktop is two columns and does not scroll — the design's own note.
       * Each column supplies the horizontal padding, which is why the rows
       * drop theirs at md.
       */}
      <div className="flex-1 overflow-y-auto pb-8 md:grid md:grid-cols-2 md:overflow-visible md:pb-0">
        <div className="md:border-r md:border-hairline md:px-7 md:py-[22px]">
        {/* ---- Access ---- */}
        <Section title="Access" first>
          <Row label="PIN">
            <button
              type="button"
              onClick={() => {
                setPinOpen((open) => !open);
                setPinState('idle');
              }}
              className="-my-3 py-3 pl-3 font-mono text-[13px] text-muted"
            >
              {pinOpen ? 'cancel' : 'change ›'}
            </button>
          </Row>

          {pinOpen && (
            <div className="flex flex-col gap-2 border-t border-rule px-gutter py-3 md:px-0">
              <div className="flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={pinCurrent}
                  onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, ''))}
                  placeholder="current"
                  aria-label="Current PIN"
                  className="h-chip flex-1 rounded-control border border-hairline bg-input px-3 text-center font-mono text-sm text-ink outline-none placeholder:text-faint focus:border-focus focus:shadow-focus"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  value={pinNext}
                  onChange={(e) => setPinNext(e.target.value.replace(/\D/g, ''))}
                  placeholder="new"
                  aria-label="New PIN"
                  className="h-chip flex-1 rounded-control border border-hairline bg-input px-3 text-center font-mono text-sm text-ink outline-none placeholder:text-faint focus:border-focus focus:shadow-focus"
                />
                <button
                  type="button"
                  onClick={() => void changePin()}
                  disabled={pinCurrent.length < 4 || pinNext.length < 4 || pinState === 'saving'}
                  className="h-chip rounded-control bg-cta-bg px-4 text-sm font-semibold text-cta-ink disabled:bg-input disabled:text-faint"
                >
                  Save
                </button>
              </div>
              {pinState !== 'idle' && pinState !== 'saving' && (
                <p
                  className={clsx(
                    'font-mono text-[11px]',
                    pinState === 'done' ? 'text-win' : 'text-warn'
                  )}
                >
                  {pinState === 'done' ? 'PIN changed' : pinState}
                </p>
              )}
            </div>
          )}

          {/*
           * Biometric unlock is designed but not built. The old row was a span
           * at opacity 0.4 (invisible in daylight), with the explanation in a
           * title attribute (tooltips don't exist on touch) and aria-disabled
           * on a span (inert). Real disabled button, full contrast, visible
           * caption below.
           */}
          <Row label="Biometric unlock">
            <button
              type="button"
              disabled
              aria-label="Biometric unlock — designed, not built yet"
              className="flex h-[26px] w-11 items-center rounded-full border border-hairline bg-surface px-[3px]"
            >
              <span className="h-5 w-5 rounded-full bg-edge" />
            </button>
          </Row>
          <Caption>designed, not built yet</Caption>
        </Section>

        {/* ---- Appearance ---- */}
        <Section title="Appearance">
          <Row label="Theme" tall>
            <span className="flex gap-1 rounded-field border border-hairline bg-surface p-[3px]">
              {(['dark', 'light'] as const).map((option) => {
                // The design has no third state; always one segment reads as
                // filled. On System, the segment that is *actually* in effect
                // is shown filled, and the caption below carries the signal
                // that it isn't pinned. aria-pressed still tracks the pinned
                // choice so a screen reader can tell the two apart.
                const pinned = choice === option;
                const active = pinned || (choice === 'system' && resolved === option);
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setChoice(option as ThemeChoice)}
                    aria-pressed={pinned}
                    className={clsx(
                      'flex h-chip items-center rounded px-[18px] text-sm capitalize',
                      active
                        ? 'border border-edge-strong bg-hairline font-medium text-ink'
                        : 'text-muted'
                    )}
                  >
                    {option}
                  </button>
                );
              })}
            </span>
          </Row>
          <Caption>
            {choice === 'system' ? (
              'follows the system by default'
            ) : (
              <button type="button" onClick={() => setChoice('system')} className="-my-3 py-3 underline underline-offset-2">
                follow the system again
              </button>
            )}
          </Caption>
        </Section>

        {/* ---- Trading day ---- */}
        <Section title="Trading day">
          {/*
           * The design puts a `›` on this row so it reads as a control; the
           * static RowValue used elsewhere has none. Without it Timezone was
           * pixel-identical to Last sync / Pending. Absolutely positioned so
           * the transparent select still fills its 52px hit box.
           */}
          <Row label="Timezone">
            <span className="relative -my-3 flex h-[52px] items-center">
              <select
                value={settings.timezone}
                onChange={(e) => void saveSettings({ timezone: e.target.value })}
                aria-label="Timezone"
                className="h-full bg-transparent pr-4 text-right font-mono text-[13px] text-muted outline-none"
              >
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {offsetLabel(zone)}
                  </option>
                ))}
              </select>
              <span aria-hidden className="pointer-events-none absolute right-0 font-mono text-[13px] text-muted">›</span>
            </span>
          </Row>

          <Row label="Day rolls over at">
            <select
              value={settings.rolloverHour}
              onChange={(e) => void saveSettings({ rolloverHour: Number(e.target.value) })}
              aria-label="Rollover hour"
              className="-my-3 h-[52px] bg-transparent text-right font-mono text-[15px] tabular-nums text-ink outline-none"
            >
              {Array.from({ length: 24 }, (_, hour) => (
                <option key={hour} value={hour}>
                  {String(hour).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </Row>
          <Caption>changing these re-derives every trading day in the journal</Caption>
        </Section>

        </div>

        <div className="flex flex-col md:px-7 md:py-[22px]">
        {/* ---- Size presets ---- */}
        <Section title="Size presets">
          <div className="flex gap-2 border-t border-rule px-gutter pb-1.5 pt-3.5 md:px-0">
            {settings.sizePresets.map((preset, index) =>
              editingPreset === index ? (
                <input
                  key={index}
                  autoFocus
                  inputMode="numeric"
                  value={presetDraft}
                  onChange={(e) => setPresetDraft(e.target.value.replace(/\D/g, ''))}
                  onBlur={() => void savePreset(index)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void savePreset(index);
                    if (e.key === 'Escape') setEditingPreset(null);
                  }}
                  aria-label={`Size preset ${index + 1}`}
                  className="h-chip w-full flex-1 rounded-control border border-focus bg-input text-center font-mono text-sm text-ink shadow-focus outline-none"
                />
              ) : (
                <button
                  key={index}
                  type="button"
                  onClick={() => {
                    setPresetDraft(String(preset));
                    setEditingPreset(index);
                  }}
                  className="h-chip flex-1 rounded-control border border-hairline bg-input font-mono text-sm"
                >
                  ${preset}
                </button>
              )
            )}
          </div>
          <Caption>tap to edit</Caption>
        </Section>

        {/* ---- Sources ---- */}
        <SourcesSection
          sources={orderedSources}
          trades={trades ?? []}
          loading={sourcesLoading}
        />

        {/* ---- Sync ---- */}
        <Section title="Sync">
          <Row label="Last sync">
            <RowValue>
              {syncState?.lastSync
                ? new Intl.DateTimeFormat('en-GB', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                    hour12: false,
                    timeZone: settings.timezone,
                  }).format(new Date(syncState.lastSync))
                : 'never'}
            </RowValue>
          </Row>

          <Row label="Pending">
            <RowValue>
              <span className={syncState?.pending ? 'text-warn' : undefined}>
                {syncState?.pending ?? 0}
              </span>{' '}
              queued
            </RowValue>
          </Row>

          {/* Only when there is something to decide about. */}
          {!!syncState?.dead && (
            <Row label="Failed">
              <span className="flex items-center gap-3">
                <RowValue>
                  <span className="text-warn">{syncState.dead}</span> gave up
                </RowValue>
                <button
                  type="button"
                  onClick={() => void retryDead().then(() => sync())}
                  className="h-chip rounded-control border border-hairline bg-input px-4 text-sm font-medium"
                >
                  Retry
                </button>
              </span>
            </Row>
          )}

          <Row label="Sync now">
            <button
              type="button"
              onClick={() => void sync()}
              className="h-chip rounded-control border border-hairline bg-input px-4 text-sm font-medium"
            >
              {syncState?.running ? 'Syncing…' : 'Sync'}
            </button>
          </Row>

          {/*
           * Two taps rather than a native confirm — this is the only
           * destructive-looking control in Settings and a browser dialog would
           * be the only modal in the product.
           */}
          <Row label="Force resync">
            <button
              type="button"
              onClick={() => {
                if (!confirmResync) {
                  setConfirmResync(true);
                  window.setTimeout(() => setConfirmResync(false), 4000);
                  return;
                }
                setConfirmResync(false);
                void forceResync();
              }}
              className="h-chip rounded-control border border-hairline bg-input px-4 text-sm font-medium"
            >
              {confirmResync ? 'Confirm?' : 'Resync'}
            </button>
          </Row>
          <Caption>re-pulls every row from the server</Caption>

          {syncState?.lastError && <Caption>last error · {syncState.lastError}</Caption>}
        </Section>

        {/*
         * The disclaimer is drawn as a footer with a hairline above and
         * `margin-top: auto` pinning it to the bottom of the column. Without
         * `mt-auto` it reads as a trailing sentence after Sync; the column is
         * now a flex-col so `mt-auto` has something to push against.
         */}
        <p className="mt-auto border-t border-hairline px-gutter pt-[18px] font-mono text-[11px] leading-relaxed text-faint md:px-0">
          P&amp;L is gross. Priority fees, slippage and platform fees are not deducted.
        </p>

        {settings.sizePresets.join() !== DEFAULT_SETTINGS.sizePresets.join() && (
          <button
            type="button"
            onClick={() => void saveSettings({ sizePresets: DEFAULT_SETTINGS.sizePresets })}
            className="px-gutter py-3 pt-6 text-left font-mono text-[11px] text-muted underline underline-offset-2 md:px-0"
          >
            reset presets
          </button>
        )}
        </div>
      </div>
    </AppShell>
  );
}
