'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { Row, Section } from '@/components/settings/Rows';
import { SourceRowsSkeleton } from '@/components/Skeleton';
import { useSourceMutations, useTradeMutations } from '@/lib/resources';
import type { Source, Trade } from '@/lib/types';

/**
 * Sources: add, rename, archive, merge.
 *
 * Merge is the one that matters. `Cupsey` and `cupsey` will both get created
 * eventually, and until they are merged that caller's stats are split across
 * two rows in Insights — which is exactly the question Insights exists to
 * answer.
 */

type Mode =
  | { kind: 'idle' }
  | { kind: 'adding' }
  | { kind: 'renaming'; id: string }
  | { kind: 'merging'; id: string };

export function SourcesSection({
  sources,
  trades,
  loading,
}: {
  sources: Source[];
  trades: Trade[];
  /** True until the local mirror has been read — an empty list is not a fact yet. */
  loading?: boolean;
}) {
  const [mode, setMode] = useState<Mode>({ kind: 'idle' });
  const [draft, setDraft] = useState('');
  const { create: createSource, update: updateSource } = useSourceMutations();
  const { update: updateTrade } = useTradeMutations();

  const countFor = (id: string) => trades.filter((t) => t.source_id === id).length;
  const now = () => new Date().toISOString();

  const add = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const stamp = now();
    await createSource({
      id: crypto.randomUUID(),
      name: trimmed,
      kind: 'kol',
      platform: null,
      active: true,
      last_used_at: null,
      updated_at: stamp,
      deleted_at: null,
      created_at: stamp,
    });
  };

  const rename = async (source: Source, name: string) => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === source.name) return;
    await updateSource(source.id, { name: trimmed });
  };

  const setArchived = async (source: Source, active: boolean) => {
    await updateSource(source.id, { active });
  };

  /**
   * Repoints every trade, then archives the absorbed source rather than
   * deleting it — a hard delete would break the foreign key on any trade the
   * repoint missed, and archiving is reversible if the merge was a mistake.
   */
  const merge = async (from: Source, intoId: string) => {
    const into = sources.find((s) => s.id === intoId);
    if (!into || into.id === from.id) return;

    for (const trade of trades.filter((t) => t.source_id === from.id)) {
      await updateTrade(trade.id, { source_id: into.id });
    }
    await setArchived(from, false);
    setMode({ kind: 'idle' });
  };

  const submitDraft = async () => {
    if (mode.kind === 'adding') await add(draft);
    if (mode.kind === 'renaming') {
      const source = sources.find((s) => s.id === mode.id);
      if (source) await rename(source, draft);
    }
    setDraft('');
    setMode({ kind: 'idle' });
  };

  const fieldClass =
    'h-chip flex-1 rounded-control border border-focus bg-input px-3 text-sm text-ink shadow-focus outline-none placeholder:text-faint';

  return (
    <Section
      title="Sources"
      action={
        <button
          type="button"
          onClick={() => {
            setDraft('');
            setMode({ kind: 'adding' });
          }}
          className='relative flex items-center px-3 py-3 text-[10px] normal-case tracking-normal text-muted after:absolute after:-inset-y-3 after:inset-x-0 after:content-[""]'
        >
          + add
        </button>
      }
    >
      {mode.kind === 'adding' && (
        <div className="flex gap-2 border-t border-rule px-gutter py-2.5 md:px-0">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitDraft();
              if (e.key === 'Escape') setMode({ kind: 'idle' });
            }}
            placeholder="Caller name"
            aria-label="New source name"
            className={fieldClass}
          />
          <button
            type="button"
            onClick={() => void submitDraft()}
            className="h-chip rounded-control bg-cta-bg px-4 text-sm font-semibold text-cta-ink"
          >
            Add
          </button>
        </div>
      )}

      {loading && <SourceRowsSkeleton />}

      {(loading ? [] : sources).map((source) => {
        const archived = !source.active;
        const count = countFor(source.id);

        if (mode.kind === 'renaming' && mode.id === source.id) {
          return (
            <div key={source.id} className="flex gap-2 border-t border-rule px-gutter py-2.5 md:px-0">
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitDraft();
                  if (e.key === 'Escape') setMode({ kind: 'idle' });
                }}
                aria-label={`Rename ${source.name}`}
                className={fieldClass}
              />
              <button
                type="button"
                onClick={() => void submitDraft()}
                className="h-chip rounded-control bg-cta-bg px-4 text-sm font-semibold text-cta-ink"
              >
                Save
              </button>
            </div>
          );
        }

        if (mode.kind === 'merging' && mode.id === source.id) {
          return (
            <div key={source.id} className="flex items-center gap-2 border-t border-rule px-gutter py-2.5 md:px-0">
              <span className="text-[15px]">{source.name} →</span>
              <select
                autoFocus
                defaultValue=""
                onChange={(e) => e.target.value && void merge(source, e.target.value)}
                aria-label={`Merge ${source.name} into`}
                className={clsx(fieldClass, 'font-sans')}
              >
                <option value="" disabled>
                  merge into…
                </option>
                {sources
                  .filter((s) => s.id !== source.id && s.active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => setMode({ kind: 'idle' })}
                className="-my-3 py-3 pl-2 font-mono text-xs text-muted"
              >
                cancel
              </button>
            </div>
          );
        }

        return (
          <div
            key={source.id}
            className={clsx(
              'grid grid-cols-[1fr_auto_auto] items-center gap-3.5 border-t border-rule px-gutter md:px-0',
              'h-row-backfill',
              archived && 'opacity-60'
            )}
          >
            <span className="text-[15px]">{source.name}</span>
            <span className="font-mono text-xs tabular-nums text-faint">
              {archived ? `${count} · archived` : `${count} ${count === 1 ? 'trade' : 'trades'}`}
            </span>

            {/*
             * The rename/merge span still reads as one text run — 12px mono in
             * --muted with a · separator — but each button now takes a 44px
             * vertical hit area via -my-3/py-3 without displacing anything.
             * The row is h-row-backfill (50px), so the padding sits inside.
             */}
            <span className="flex items-center gap-3 font-mono text-xs">
              {archived ? (
                <button type="button" onClick={() => void setArchived(source, true)} className="-my-3 py-3 pl-2 text-muted">
                  restore
                </button>
              ) : source.kind === 'self' ? (
                // Self is the default every trade falls back to; renaming or
                // absorbing it would leave entries pointing at nothing.
                <span className="text-faint">·</span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(source.name);
                      setMode({ kind: 'renaming', id: source.id });
                    }}
                    className="-my-3 py-3 pl-2 text-muted"
                  >
                    rename
                  </button>
                  <span className="text-faint">·</span>
                  <button
                    type="button"
                    onClick={() => setMode({ kind: 'merging', id: source.id })}
                    className="-my-3 py-3 pr-2 text-muted"
                  >
                    merge
                  </button>
                </>
              )}
            </span>
          </div>
        );
      })}
    </Section>
  );
}
