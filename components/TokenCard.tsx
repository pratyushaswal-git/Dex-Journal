import { truncateAddress } from '@/lib/address';
import type { ResolvedToken } from '@/lib/dexscreener';
import { formatMcap, formatPrice } from '@/lib/format';

/** Token card, three states: resolved · resolving · no pair. */

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-sans text-[10px] uppercase tracking-[0.1em] text-faint">
        {label}
      </span>
      <span className="text-base">{value}</span>
    </div>
  );
}

export function TokenCard({ token }: { token: ResolvedToken }) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-4">
      <div className="flex items-center gap-[14px]">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-hairline bg-input font-mono text-[15px] font-semibold">
          {token.symbol.replace(/^\$/, '').charAt(0).toUpperCase()}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold tracking-[0.03em]">{token.symbol}</span>
            <span className="truncate text-[13px] text-muted">{token.tokenName}</span>
          </div>
          <div className="font-mono text-[11px] text-faint">
            {token.chain} · {token.dex} · {truncateAddress(token.contractAddress, 4, 4)}
          </div>
        </div>

        <div className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-win-edge text-xs text-win">
          ✓
        </div>
      </div>

      <div className="my-4 h-px bg-hairline" />

      <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
        <Stat label="Entry mcap" value={formatMcap(token.mcap)} />
        <Stat label="Price" value={formatPrice(token.price)} />
        <Stat label="Liquidity" value={formatMcap(token.liquidity)} />
      </div>

      {token.thin && (
        <p className="mt-3 border-t border-hairline pt-3 font-mono text-[11px] text-warn">
          thin liquidity · this price may not be executable
        </p>
      )}
    </div>
  );
}

/** Resolving — skeleton in the card's own shape, so nothing shifts on arrival. */
export function TokenCardSkeleton() {
  return (
    <div className="rounded-card border border-hairline bg-surface p-4">
      <div className="flex items-center gap-[14px]">
        <div className="h-10 w-10 rounded-control bg-input" />
        <div className="flex flex-1 flex-col gap-[9px]">
          <div className="h-[13px] w-[52%] rounded-sm bg-input" />
          <div className="h-[10px] w-[74%] rounded-sm bg-skeleton-dim" />
        </div>
      </div>

      <div className="my-4 h-px bg-hairline" />

      <div className="grid grid-cols-3 gap-3">
        {[80, 88, 70].map((width, index) => (
          <div key={index} className="flex flex-col gap-2">
            <div className="h-2 w-[60%] rounded-sm bg-skeleton-dim" />
            <div className="h-[14px] rounded-sm bg-input" style={{ width: `${width}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Not found — offer manual, don't scold. */
export function NoPairCard({
  address,
  checkedAt,
}: {
  address: string;
  checkedAt: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-hairline bg-surface p-[18px]">
      <div className="flex items-center gap-2.5">
        <span className="flex h-5 w-5 items-center justify-center rounded-meta border border-warn-edge font-mono text-xs text-warn">
          !
        </span>
        <span className="text-[15px] font-semibold">No tradeable pair</span>
      </div>

      <p className="text-[13px] leading-[1.55] text-muted">
        Checked Solana, BNB Chain and Base. The address is valid but has no pool with liquidity.
      </p>

      <div className="border-t border-hairline pt-3 font-mono text-[11px] text-faint">
        {truncateAddress(address)} · checked {checkedAt}
      </div>
    </div>
  );
}
