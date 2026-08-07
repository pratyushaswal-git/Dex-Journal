'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { startSync } from '@/lib/sync';

/**
 * Starts background sync once the app is behind the session cookie.
 *
 * Skipped on /login, where every request would 401 — middleware lets that page
 * through precisely because there is no session yet.
 */
export function SyncProvider() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === '/login') return;
    return startSync();
  }, [pathname]);

  return null;
}
