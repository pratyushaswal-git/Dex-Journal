import { defaultCache } from '@serwist/next/worker';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { NetworkOnly, Serwist } from 'serwist';

/**
 * Service worker. Its only job is the app shell: precache the build output so
 * a PWA cold launch paints without touching the network.
 *
 * It must not get involved in data. Every read is a server round trip and
 * every write is authenticated and mutating — a cached 200 from one of those
 * would either show data that is not there or silently swallow a write.
 */

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Never cache the API. These carry the session and mutate state; serving
    // a stale one would show data that is not there, or swallow a write.
    {
      matcher: ({ url }) => url.pathname.startsWith('/api/'),
      handler: new NetworkOnly(),
    },
    // DexScreener is live market data. A cached price is a wrong price, and
    // recording one as an entry is the failure this app cannot have.
    {
      matcher: ({ url }) => url.hostname === 'api.dexscreener.com',
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
});

serwist.addEventListeners();
