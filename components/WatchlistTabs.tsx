'use client';

import { useState } from 'react';
import clsx from 'clsx';
import type { WatchlistList } from '@/lib/types';

/**
 * Named lists: Runners · Blue chips · CT calls · +
 *
 * "All" is not in the design mock, but the mock has no ungrouped entries.
 * Without it, anything added before a list existed — or added with no list
 * selected — would be unreachable. It leads, then the named lists in creation
 * order, then the + chip.
 */

const NEW_LIST = '__new__';

export function WatchlistTabs({
  lists,
  counts,
  selected,
  onSelect,
  onCreate,
  onDelete,
}: {
  lists: WatchlistList[];
  counts: Map<string | null, number>;
  selected: string | null;
  onSelect: (listId: string | null) => void;
  onCreate: (name: string) => void;
  onDelete: (listId: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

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
        className={clsx(
          /* Chip stays 34px per the design, but the target grows to 44px with a
 * pseudo-element — see CLAUDE.md Interactions. -inset-y-[5px] gives 44px
 * vertical; -inset-x-[3px] against the 8px gap leaves 2px clear either side. */
'relative flex h-[34px] shrink-0 items-center after:absolute after:-inset-y-[5px] after:-inset-x-[3px] after:content-[""] rounded-control border px-3.5 text-[13px]',
          selected === null
            ? 'border-edge-strong bg-hairline font-medium text-ink'
            : 'border-hairline bg-surface text-muted'
        )}
      >
        All
      </button>

      {lists.map((list) => (
        <button
          key={list.id}
          type="button"
          onClick={() => onSelect(list.id)}
          // Long-press deletes; there is no room for an × on every chip and
          // the design does not show one. The default list is exempt —
          // without it, new entries would have nowhere to go.
          onContextMenu={(event) => {
            event.preventDefault();
            if (!list.is_default) onDelete(list.id);
          }}
          className={clsx(
            /* Chip stays 34px per the design, but the target grows to 44px with a
 * pseudo-element — see CLAUDE.md Interactions. -inset-y-[5px] gives 44px
 * vertical; -inset-x-[3px] against the 8px gap leaves 2px clear either side. */
'relative flex h-[34px] shrink-0 items-center after:absolute after:-inset-y-[5px] after:-inset-x-[3px] after:content-[""] gap-1.5 rounded-control border px-3.5 text-[13px]',
            selected === list.id
              ? 'border-edge-strong bg-hairline font-medium text-ink'
              : 'border-hairline bg-surface text-muted'
          )}
        >
          <span>{list.name}</span>
          <span className="font-mono text-[11px] text-faint">
            {counts.get(list.id) ?? 0}
          </span>
        </button>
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
