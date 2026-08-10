import type { TokenMeta } from './types';

/**
 * Immutable token metadata, cached by contract address for the life of the
 * tab.
 *
 * Was IndexedDB — held forever across sessions. In an online-only world the
 * marginal win of persisting it is small (metadata never changes, but the
 * price fetch that gets it is one request anyway), and dropping the store
 * removes the last consumer of Dexie's persistence. If a session-long cache
 * turns out not to be enough, back it with localStorage — but do it because
 * a measurement showed it, not because the old code did.
 */

const cache = new Map<string, TokenMeta>();

export function getCachedToken(contractAddress: string): TokenMeta | undefined {
  return cache.get(contractAddress);
}

export function cacheToken(token: TokenMeta): void {
  cache.set(token.contract_address, token);
}
