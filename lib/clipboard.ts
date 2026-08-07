import { parseAddress } from './address';
import { resolveToken, type ResolveResult } from './dexscreener';

/**
 * Pre-resolve the clipboard — the single trick that makes logging feel
 * instant.
 *
 * The user copies the CA *before* opening the app, every time. So on focus we
 * silently read the clipboard, and if it parses as a contract address we start
 * the DexScreener fetch immediately. By the time the thumb reaches the paste
 * target the response is already in memory.
 *
 * iOS Safari refuses a clipboard read without a user gesture, so there this
 * degrades to fetching at the instant of tap — which is what we would have
 * done anyway. Large win on Android, no loss anywhere.
 */

/** address -> in-flight or settled lookup. */
const primed = new Map<string, Promise<ResolveResult>>();

/** Metadata is immutable but price is not; a primed result goes stale. */
const PRIME_TTL_MS = 20_000;
const primedAt = new Map<string, number>();

function isFresh(address: string): boolean {
  const at = primedAt.get(address);
  return at !== undefined && Date.now() - at < PRIME_TTL_MS;
}

/**
 * Starts (or reuses) a lookup for an address. Safe to call repeatedly — the
 * in-flight promise is shared rather than refetched.
 */
export function prime(address: string): Promise<ResolveResult> {
  const existing = primed.get(address);
  if (existing && isFresh(address)) return existing;

  const lookup = resolveToken(address);
  primed.set(address, lookup);
  primedAt.set(address, Date.now());
  return lookup;
}

/** The primed lookup for an address, if one is still fresh. */
export function takePrimed(address: string): Promise<ResolveResult> | null {
  return isFresh(address) ? (primed.get(address) ?? null) : null;
}

/**
 * Reads the clipboard and primes a lookup if it holds an address.
 * Returns the address it primed, or null — never throws, because a denied
 * clipboard is the expected case on iOS and not worth surfacing.
 */
export async function primeFromClipboard(): Promise<string | null> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return null;

  try {
    const text = await navigator.clipboard.readText();
    const parsed = parseAddress(text);
    if (!parsed) return null;

    void prime(parsed.address);
    return parsed.address;
  } catch {
    // Denied, or no permission without a gesture. Expected on iOS Safari.
    return null;
  }
}

/**
 * Primes on focus and on becoming visible. Returns an unsubscribe function.
 *
 * Both events fire because they cover different cases: visibilitychange for
 * an app resumed from the background, focus for a tab switched back to.
 */
export function watchClipboard(onPrimed?: (address: string) => void): () => void {
  const run = async () => {
    const address = await primeFromClipboard();
    if (address) onPrimed?.(address);
  };

  const onVisible = () => {
    if (document.visibilityState === 'visible') void run();
  };

  void run();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', run);

  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', run);
  };
}
