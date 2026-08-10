'use client';

import { SWRConfig } from 'swr';
import { fetcher } from '@/lib/api';

/**
 * SWR configuration. The old sync loop, outbox and IndexedDB mirror are gone —
 * every read hits `/api/*` through SWR's cache, and every write goes through
 * an optimistic `mutate()` in `lib/resources.ts`.
 *
 * `revalidateOnFocus` is on so a second device's write reaches this one when
 * it comes back to the tab. `revalidateOnReconnect` catches offline-then-online.
 * Retries are off — a failed mutation is surfaced to the user at the call
 * site, and re-issuing writes silently would be exactly the queue behaviour
 * we're deleting.
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig
      value={{
        fetcher,
        revalidateOnFocus: true,
        revalidateOnReconnect: true,
        shouldRetryOnError: false,
        dedupingInterval: 2_000,
      }}
    >
      {children}
    </SWRConfig>
  );
}
