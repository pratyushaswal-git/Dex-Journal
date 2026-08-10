'use client';

import useSWR, { useSWRConfig } from 'swr';
import { del, fetcher, patchJson, postJson } from './api';
import type {
  Source,
  Trade,
  WatchlistEntry,
  WatchlistList,
} from './types';

/**
 * SWR hooks and optimistic mutations, one set per resource.
 *
 * `useX()` returns `{ items, isLoading, error, mutate }`. `isLoading` is SWR's
 * built-in — it is true only on the very first fetch and false once a cache
 * value exists, so a filter change or a revalidation does not skeleton the
 * screen a second time.
 *
 * Every mutation follows the same shape:
 *
 *   mutate(KEY, patch(current), {
 *     optimisticData: patch(current),
 *     rollbackOnError: true,
 *     revalidate: false,
 *   })
 *     .then(actualServerRow => { ... })
 *
 * `revalidate: false` matters: the server has already returned the canonical
 * row from the POST/PATCH, so a follow-up GET of the whole list would only
 * cost latency for no new information. A focus revalidation still catches
 * anything a second device wrote.
 */

const K = {
  trades: '/api/trades',
  sources: '/api/sources',
  watchlist: '/api/watchlist',
  watchlist_lists: '/api/watchlist-lists',
} as const;

type ListResponse<T> = { rows: T[] };
type RowResponse<T> = { row: T };

/* ------------------------------ trades ------------------------------ */

export function useTrades() {
  const { data, error, isLoading, mutate } = useSWR<ListResponse<Trade>>(
    K.trades,
    fetcher
  );
  return {
    trades: data?.rows,
    isLoading,
    error,
    mutate,
  };
}

export function useTradeMutations() {
  const { mutate } = useSWRConfig();

  const create = async (row: Trade): Promise<Trade> => {
    const optimistic = (current: ListResponse<Trade> | undefined): ListResponse<Trade> => ({
      rows: [...(current?.rows ?? []), row],
    });

    const server = await mutate<ListResponse<Trade>>(
      K.trades,
      async (current) => {
        const { row: saved } = await postJson<RowResponse<Trade>>(K.trades, row);
        return {
          rows: (current?.rows ?? []).map((t) => (t.id === row.id ? saved : t)).concat(
            (current?.rows ?? []).some((t) => t.id === row.id) ? [] : [saved]
          ),
        };
      },
      {
        optimisticData: optimistic,
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );

    const saved = server?.rows.find((t) => t.id === row.id);
    if (!saved) throw new Error('trade did not appear in cache after create');
    return saved;
  };

  const update = async (id: string, patch: Partial<Trade>): Promise<Trade> => {
    const applyPatch = (current: ListResponse<Trade> | undefined): ListResponse<Trade> => ({
      rows: (current?.rows ?? []).map((t) =>
        t.id === id ? { ...t, ...patch } : t
      ),
    });

    const server = await mutate<ListResponse<Trade>>(
      K.trades,
      async (current) => {
        const { row: saved } = await patchJson<RowResponse<Trade>>(
          `${K.trades}/${id}`,
          patch
        );
        return {
          rows: (current?.rows ?? []).map((t) => (t.id === id ? saved : t)),
        };
      },
      {
        optimisticData: applyPatch,
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );

    const saved = server?.rows.find((t) => t.id === id);
    if (!saved) throw new Error('trade missing from cache after update');
    return saved;
  };

  const remove = async (id: string): Promise<void> => {
    await mutate<ListResponse<Trade>>(
      K.trades,
      async (current) => {
        await del(`${K.trades}/${id}`);
        return { rows: (current?.rows ?? []).filter((t) => t.id !== id) };
      },
      {
        optimisticData: (current) => ({
          rows: (current?.rows ?? []).filter((t) => t.id !== id),
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );
  };

  return { create, update, remove };
}

/* ------------------------------ sources ------------------------------ */

export function useSources() {
  const { data, error, isLoading, mutate } = useSWR<ListResponse<Source>>(
    K.sources,
    fetcher
  );
  return {
    sources: data?.rows,
    isLoading,
    error,
    mutate,
  };
}

export function useSourceMutations() {
  const { mutate } = useSWRConfig();

  const create = async (row: Source): Promise<Source> => {
    const server = await mutate<ListResponse<Source>>(
      K.sources,
      async (current) => {
        const { row: saved } = await postJson<RowResponse<Source>>(K.sources, row);
        const next = (current?.rows ?? []).some((s) => s.id === row.id)
          ? (current?.rows ?? []).map((s) => (s.id === row.id ? saved : s))
          : [...(current?.rows ?? []), saved];
        return { rows: next };
      },
      {
        optimisticData: (current) => ({
          rows: [...(current?.rows ?? []), row],
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );

    const saved = server?.rows.find((s) => s.id === row.id);
    if (!saved) throw new Error('source missing from cache after create');
    return saved;
  };

  const update = async (id: string, patch: Partial<Source>): Promise<Source> => {
    const server = await mutate<ListResponse<Source>>(
      K.sources,
      async (current) => {
        const { row: saved } = await patchJson<RowResponse<Source>>(
          `${K.sources}/${id}`,
          patch
        );
        return {
          rows: (current?.rows ?? []).map((s) => (s.id === id ? saved : s)),
        };
      },
      {
        optimisticData: (current) => ({
          rows: (current?.rows ?? []).map((s) =>
            s.id === id ? { ...s, ...patch } : s
          ),
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );

    const saved = server?.rows.find((s) => s.id === id);
    if (!saved) throw new Error('source missing from cache after update');
    return saved;
  };

  return { create, update };
}

/* ---------------------------- watchlist ---------------------------- */

export function useWatchlist() {
  const { data, error, isLoading, mutate } = useSWR<ListResponse<WatchlistEntry>>(
    K.watchlist,
    fetcher
  );
  return {
    entries: data?.rows,
    isLoading,
    error,
    mutate,
  };
}

export function useWatchlistMutations() {
  const { mutate } = useSWRConfig();

  const create = async (row: WatchlistEntry): Promise<WatchlistEntry> => {
    const server = await mutate<ListResponse<WatchlistEntry>>(
      K.watchlist,
      async (current) => {
        const { row: saved } = await postJson<RowResponse<WatchlistEntry>>(
          K.watchlist,
          row
        );
        const next = (current?.rows ?? []).some((e) => e.id === row.id)
          ? (current?.rows ?? []).map((e) => (e.id === row.id ? saved : e))
          : [...(current?.rows ?? []), saved];
        return { rows: next };
      },
      {
        optimisticData: (current) => ({
          rows: [...(current?.rows ?? []), row],
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );

    const saved = server?.rows.find((e) => e.id === row.id);
    if (!saved) throw new Error('watchlist entry missing from cache after create');
    return saved;
  };

  const update = async (
    id: string,
    patch: Partial<WatchlistEntry>
  ): Promise<WatchlistEntry> => {
    const server = await mutate<ListResponse<WatchlistEntry>>(
      K.watchlist,
      async (current) => {
        const { row: saved } = await patchJson<RowResponse<WatchlistEntry>>(
          `${K.watchlist}/${id}`,
          patch
        );
        return {
          rows: (current?.rows ?? []).map((e) => (e.id === id ? saved : e)),
        };
      },
      {
        optimisticData: (current) => ({
          rows: (current?.rows ?? []).map((e) =>
            e.id === id ? { ...e, ...patch } : e
          ),
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );

    const saved = server?.rows.find((e) => e.id === id);
    if (!saved) throw new Error('watchlist entry missing from cache after update');
    return saved;
  };

  const remove = async (id: string): Promise<void> => {
    await mutate<ListResponse<WatchlistEntry>>(
      K.watchlist,
      async (current) => {
        await del(`${K.watchlist}/${id}`);
        return { rows: (current?.rows ?? []).filter((e) => e.id !== id) };
      },
      {
        optimisticData: (current) => ({
          rows: (current?.rows ?? []).filter((e) => e.id !== id),
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );
  };

  return { create, update, remove };
}

/* ------------------------- watchlist lists ------------------------- */

export function useWatchlistLists() {
  const { data, error, isLoading, mutate } = useSWR<ListResponse<WatchlistList>>(
    K.watchlist_lists,
    fetcher
  );
  return {
    lists: data?.rows,
    isLoading,
    error,
    mutate,
  };
}

export function useWatchlistListMutations() {
  const { mutate } = useSWRConfig();

  const create = async (row: WatchlistList): Promise<WatchlistList> => {
    const server = await mutate<ListResponse<WatchlistList>>(
      K.watchlist_lists,
      async (current) => {
        const { row: saved } = await postJson<RowResponse<WatchlistList>>(
          K.watchlist_lists,
          row
        );
        const next = (current?.rows ?? []).some((l) => l.id === row.id)
          ? (current?.rows ?? []).map((l) => (l.id === row.id ? saved : l))
          : [...(current?.rows ?? []), saved];
        return { rows: next };
      },
      {
        optimisticData: (current) => ({
          rows: [...(current?.rows ?? []), row],
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );

    const saved = server?.rows.find((l) => l.id === row.id);
    if (!saved) throw new Error('watchlist list missing from cache after create');
    return saved;
  };

  const remove = async (id: string): Promise<void> => {
    await mutate<ListResponse<WatchlistList>>(
      K.watchlist_lists,
      async (current) => {
        await del(`${K.watchlist_lists}/${id}`);
        return { rows: (current?.rows ?? []).filter((l) => l.id !== id) };
      },
      {
        optimisticData: (current) => ({
          rows: (current?.rows ?? []).filter((l) => l.id !== id),
        }),
        rollbackOnError: true,
        revalidate: false,
        populateCache: true,
      }
    );
  };

  return { create, remove };
}
