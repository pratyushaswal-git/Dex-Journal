import { sameAddress } from './address';

/**
 * DexScreener, called directly from the browser.
 *
 * CORS is open (`access-control-allow-origin: *`, verified against the live
 * API), so skipping a server hop saves 100–200ms on the one operation in this
 * app that genuinely needs the network in real time.
 *
 * This API returns current state only — there is no historical price endpoint.
 * Every other design decision in the app follows from that.
 */

const BASE = 'https://api.dexscreener.com/latest/dex';

/**
 * A pair with no meaningful pool is worse than no pair at all: its price is
 * whatever the last trade happened to be, and recording it would silently
 * corrupt the P&L on that trade forever.
 */
const MIN_LIQUIDITY_USD = 1;

/** Below this a quoted price is real but fragile — worth flagging, not refusing. */
const THIN_LIQUIDITY_USD = 5_000;

type DexPair = {
  chainId: string;
  dexId: string;
  pairAddress: string;
  baseToken: { address: string; name: string; symbol: string };
  quoteToken: { address: string; name: string; symbol: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
};

export type ResolvedToken = {
  contractAddress: string;
  chain: string;
  dex: string;
  pairAddress: string;
  symbol: string;
  tokenName: string;
  price: number;
  /**
   * Circulating market cap, falling back to FDV. **Null when DexScreener
   * reports neither** — wrapped assets do this (WSOL returns no figure at
   * all). Null rather than 0 so the interface can show a dash instead of a
   * market cap that is confidently wrong.
   *
   * P&L never touches this. Price is what the math uses.
   */
  mcap: number | null;
  liquidity: number;
  /** True when liquidity is thin enough that the price may not be executable. */
  thin: boolean;
};

export type ResolveResult =
  | { status: 'ok'; token: ResolvedToken }
  | { status: 'no_pair' }
  | { status: 'error'; message: string };

/**
 * Highest `liquidity.usd` wins — the deepest pool is the real one.
 *
 * Never take the first element. Wrapped SOL returns 30 pairs; WIF's Raydium
 * pool holds $3.95M against Orca's $99K, and they quote different prices and
 * different market caps. The ordering of the array is not documented and must
 * not be relied on.
 */
function bestPair(pairs: DexPair[], contractAddress: string): DexPair | null {
  const usable = pairs.filter(
    (pair) =>
      // The queried token must be the base, not the quote: pasting a token
      // that is also used as a quote asset returns pairs where it is the
      // denominator, and those price the other side.
      sameAddress(pair.baseToken?.address ?? '', contractAddress) &&
      (pair.liquidity?.usd ?? 0) >= MIN_LIQUIDITY_USD &&
      Number(pair.priceUsd) > 0
  );

  if (!usable.length) return null;

  return usable.reduce((best, pair) =>
    (pair.liquidity?.usd ?? 0) > (best.liquidity?.usd ?? 0) ? pair : best
  );
}

function toToken(pair: DexPair, contractAddress: string): ResolvedToken {
  const liquidity = pair.liquidity?.usd ?? 0;

  return {
    contractAddress,
    chain: pair.chainId,
    dex: pair.dexId,
    pairAddress: pair.pairAddress,
    symbol: pair.baseToken.symbol,
    tokenName: pair.baseToken.name,
    price: Number(pair.priceUsd),
    // marketCap and fdv differ for tokens with locked or unvested supply —
    // CAKE reports 452M against 477M. Prefer the circulating figure.
    mcap: pair.marketCap ?? pair.fdv ?? null,
    liquidity,
    thin: liquidity < THIN_LIQUIDITY_USD,
  };
}

/** Resolves one address to its deepest tradeable pair. */
export async function resolveToken(
  contractAddress: string,
  signal?: AbortSignal
): Promise<ResolveResult> {
  try {
    const response = await fetch(`${BASE}/tokens/${contractAddress}`, { signal });

    if (!response.ok) {
      return { status: 'error', message: `DexScreener ${response.status}` };
    }

    const { pairs } = (await response.json()) as { pairs: DexPair[] | null };

    // A valid address with no pool returns pairs: null, not an error.
    const pair = pairs?.length ? bestPair(pairs, contractAddress) : null;

    return pair
      ? { status: 'ok', token: toToken(pair, contractAddress) }
      : { status: 'no_pair' };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { status: 'error', message: 'aborted' };
    }
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'lookup failed',
    };
  }
}

/**
 * One request covering every open position and watchlist entry.
 *
 * The endpoint takes up to 30 comma-separated addresses, and the 300 req/min
 * limit means a 30s poll uses 2 of them. Batching exists to keep it that way
 * as positions accumulate, not because the ceiling is near.
 */
export const MAX_BATCH = 30;

export async function resolveMany(
  addresses: string[],
  signal?: AbortSignal
): Promise<Map<string, ResolvedToken>> {
  const resolved = new Map<string, ResolvedToken>();
  const unique = [...new Set(addresses.map((a) => a.trim()).filter(Boolean))];

  for (let i = 0; i < unique.length; i += MAX_BATCH) {
    const batch = unique.slice(i, i + MAX_BATCH);

    const response = await fetch(`${BASE}/tokens/${batch.join(',')}`, { signal });
    if (!response.ok) continue;

    const { pairs } = (await response.json()) as { pairs: DexPair[] | null };
    if (!pairs?.length) continue;

    // One flat array covers every address in the batch, so each address picks
    // its own best pair out of the whole response.
    for (const address of batch) {
      const pair = bestPair(pairs, address);
      if (pair) resolved.set(address, toToken(pair, address));
    }
  }

  return resolved;
}
