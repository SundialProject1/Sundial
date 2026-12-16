/** Swaps on Solana through Jupiter: quotes and unsigned swap transactions. SOL⇄wSOL is handled as a wrap/unwrap. */
import { SWAPS_ENABLED, DEX_NAME, NATIVE, IS_MAINNET } from "./constants";
import { jupQuote, jupSwapTx, type JupQuote } from "./jupiter";
import type { TxRequest } from "./actions";

export const dexEnabled = () => SWAPS_ENABLED;

export type DexQuote = {
  mode: "swap";
  inputId: string; outputId: string; amountIn: bigint; amountOut: bigint; minOut: bigint;
  priceImpactPct: number; slippageBps: number; via: string; hops: number; raw: JupQuote;
};

export async function getQuote(inputId: string, outputId: string, amountIn: bigint, slippageBps = 50): Promise<DexQuote> {
  if (!SWAPS_ENABLED) throw new Error(IS_MAINNET ? "Swaps are switched off." : "Swaps run through Jupiter, which is mainnet-only. Switch NEXT_PUBLIC_NETWORK to mainnet to trade.");
  if (inputId === outputId) throw new Error("Input and output are the same token.");
  const q = await jupQuote(inputId, outputId, amountIn, slippageBps).catch((e: Error) => {
    if (/could not find any route|no route|TOKEN_NOT_TRADABLE|COULD_NOT_FIND/i.test(e.message)) throw new Error(`${DEX_NAME} found no route for this pair. The token may have no liquidity.`);
    throw e;
  });
  const venues = Array.from(new Set(q.routePlan.map((r) => r.swapInfo.label).filter(Boolean))) as string[];
  return {
    mode: "swap", inputId, outputId, amountIn, amountOut: BigInt(q.outAmount), minOut: BigInt(q.otherAmountThreshold),
    priceImpactPct: Math.abs(Number(q.priceImpactPct) * 100), slippageBps: q.slippageBps, hops: q.routePlan.length,
    via: `${DEX_NAME}${venues.length ? ` · ${venues.slice(0, 3).join(", ")}${venues.length > 3 ? "…" : ""}` : ""}`, raw: q,
  };
}

/** One transaction: Jupiter wraps/unwraps SOL and creates token accounts inside it as needed. */
export async function buildSwapSteps(q: DexQuote, wallet: string, inSymbol: string, outSymbol: string): Promise<TxRequest[]> {
  const r = await jupSwapTx(q.raw, wallet);
  return [{ tx: r.swapTransaction, label: `Swap ${inSymbol} → ${outSymbol}` }];
}

export { NATIVE };
