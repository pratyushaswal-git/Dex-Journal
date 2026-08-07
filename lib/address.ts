/**
 * Contract address parsing.
 *
 * Accepts what actually gets pasted: a bare Solana base58 address, a bare EVM
 * address, or a DexScreener URL copied from the browser.
 */

export type ParsedAddress = {
  address: string;
  /** EVM addresses are chain-ambiguous — the same address can exist on several. */
  kind: 'solana' | 'evm';
  /** Present only when a DexScreener URL named the chain. */
  chainHint?: string;
};

// Base58 excludes 0, O, I and l precisely so they can't be confused visually.
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM = /^0x[a-fA-F0-9]{40}$/;

/** dexscreener.com/<chain>/<pairOrToken> — the chain segment is the hint. */
const DEXSCREENER_URL = /dexscreener\.com\/([a-z0-9-]+)\/([a-zA-Z0-9]+)/;

export function parseAddress(raw: string): ParsedAddress | null {
  const input = raw.trim();
  if (!input) return null;

  const url = input.match(DEXSCREENER_URL);
  if (url) {
    const [, chainHint, candidate] = url;
    const parsed = parseBare(candidate);
    // The URL may carry a pair address rather than a token address; either way
    // the tokens endpoint is wrong for a pair, so the caller resolves by pair.
    return parsed ? { ...parsed, chainHint } : null;
  }

  return parseBare(input);
}

function parseBare(input: string): ParsedAddress | null {
  if (EVM.test(input)) return { address: input, kind: 'evm' };
  if (BASE58.test(input)) return { address: input, kind: 'solana' };
  return null;
}

/** `EKpQ7v…4jNsY` — the form used everywhere an address is shown. */
export function truncateAddress(address: string, lead = 6, tail = 5): string {
  if (address.length <= lead + tail + 1) return address;
  return `${address.slice(0, lead)}…${address.slice(-tail)}`;
}

/** Case-insensitive: EVM addresses arrive in mixed checksum casing. */
export function sameAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}
