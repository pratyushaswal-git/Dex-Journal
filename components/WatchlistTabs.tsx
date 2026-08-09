'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { WatchlistList } from '@/lib/types';

/**
 * Named lists: Runners · Blue chips · CT calls · +
 *
 * "All" is not in the design mock, but the mock has no ungrouped entries.
 * Without it, anything added before a list existed — or added with no list
 * selected — would be unreachable. It leads, then the named lists in creation
 * order, then the + chip.
 *
 * List counts render only in the header text (`Runners · 4`), never on the
 * chips themselves — the design leaves chips bare and the double-render made
 * chips ~14px wider than drawn, so fewer fit before the overflow scroll kicks
 * in.
 *
 * Delete is a two-tap confirm on the chip itself: long-press (pointer, works
 * on iOS Safari — onContextMenu does not) arms the chip; the label swaps to
 * `delete?` for 4s; a second tap deletes. Same idiom as Force resync, so no
 * modal enters the product. Right-click still works on desktop as a shortcut.
 * The default list is exempt — without it, new entries would have nowhere to
 * go.
 */

const NEW_LIST = '__new__';
const LONG_PRESS_MS = 500;
const CONFIRM_MS = 4000;

const chipClass = (selected: boolean) =>
  clsx(
    'relative flex h-[34px] shrink-0 items-center rounded-control border px-3.5 text-[13px] after:absolute after:-inset-y-[5px] after:-inset-x-[3px] after:content-[""]',
    selected
      ? 'border-edge-strong bg-hairline font-medium text-ink'
      : 'border-hairline bg-surface text-muted'
  );

export function WatchlistTabs({
  lists,
  selected,
  onSelect,
  onCreate,
  onDelete,
}: {
  lists: WatchlistList[];
  selected: string | null;
  onSelect: (listId: string | null) => void;
  onCreate: (name: string) => void;
  onDelete: (listId: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [armed, setArmed] = useState<string | null>(null);

  // Auto-disarm after a beat so a stray long-press doesn't leave a chip in
  // confirm state forever.
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(null), CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);

  const submit = () => {
    const trimmed = name.trim();
    if (trimmed) onCreate(trimmed);
    setName('');
    setCreating(false);
  };

  return (
    <div className="flex items-center gap-2 overflow-x-auto border-b border-hairline px-gutter py-3">
      <button
        type="button"
        onClick={() => onSelect(null)}
        className={chipClass(selected === null)}
      >
        All
      </button>

      {lists.map((list) => (
        <ListChip
          key={list.id}
          list={list}
          selected={selected === list.id}
          armed={armed === list.id}
          onSelect={() => onSelect(list.id)}
          onArm={() => {
            if (!list.is_default) setArmed(list.id);
          }}
          onConfirmDelete={() => {
            setArmed(null);
            onDelete(list.id);
          }}
        />
      ))}

      {creating ? (
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={submit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
            if (event.key === 'Escape') {
              setName('');
              setCreating(false);
            }
          }}
          placeholder="list name"
          aria-label="New list name"
          maxLength={24}
          className="h-[34px] w-32 shrink-0 rounded-control border border-focus bg-input px-3 text-[13px] text-ink shadow-focus outline-none placeholder:text-faint"
        />
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          aria-label="New list"
          data-testid={NEW_LIST}
          className='relative flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-control border border-dashed border-edge text-base text-muted after:absolute after:-inset-y-[5px] after:-inset-x-[5px] after:content-[""]'
        >
          +
        </button>
      )}
    </div>
  );
}

function ListChip({
  list,
  selected,
  armed,
  onSelect,
  onArm,
  onConfirmDelete,
}: {
  list: WatchlistList;
  selected: boolean;
  armed: boolean;
  onSelect: () => void;
  onArm: () => void;
  onConfirmDelete: () => void;
}) {
  const pressTimer = useRef<number | null>(null);
  // If the long-press fired, the pointerup that follows should not also
  // trigger select — the user meant to arm, not switch lists.
  const suppressClick = useRef(false);

  const clearTimer = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  return (
    <button
      type="button"
      onPointerDown={(event) => {
        // Only primary pointer, and only if the chip isn't already armed —
        // once armed a tap should confirm, not re-arm.
        if (event.button !== 0 || armed || list.is_default) return;
        suppressClick.current = false;
        pressTimer.current = window.setTimeout(() => {
          suppressClick.current = true;
          pressTimer.current = null;
          onArm();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={clearTimer}
      onPointerCancel={clearTimer}
      onPointerLeave={clearTimer}
      onClick={() => {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        if (armed) {
          onConfirmDelete();
          return;
        }
        onSelect();
      }}
      // Right-click stays for desktop.
      onContextMenu={(event) => {
        event.preventDefault();
        if (!list.is_default) onArm();
      }}
      className={chipClass(selected)}
    >
      {armed ? 'delete?' : list.name}
    </button>
  );
}
