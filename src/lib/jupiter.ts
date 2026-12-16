/** Thin server-side client for Jupiter's public APIs: tokens, prices, and swaps. Every call is best-effort. */
import { JUP_API } from "./constants";

export async function jup<T>(path: string, revalidate = 30, init?: RequestInit, attempt = 0): Promise<T> {
  const r = await fetch(`${JUP_API}${path}`, { ...init, headers: { accept: "application/json", ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers }, ...(init?.method === "POST" || revalidate === 0 ? { cache: "no-store" as const } : { next: { revalidate } }) });
  // The public API allows ~60 requests/minute: back off briefly on 429 before giving up.
  if (r.status === 429 && attempt < 3) {
    await new Promise((res) => setTimeout(res, 800 * 2 ** attempt + Math.random() * 300));
    return jup<T>(path, revalidate, init, attempt + 1);
  }
  if (!r.ok) {
    const body = await r.text().catch(() => "");
    let msg = body.slice(0, 200);
    try { const j = JSON.parse(body) as { error?: string; message?: string }; msg = j.error || j.message || msg; } catch { /* not json */ }
    throw new Error(r.status === 429 ? "Jupiter is rate-limiting this server right now. Try again in a minute." : `Jupiter ${path.split("?")[0]} → ${r.status}${msg ? `: ${msg}` : ""}`);
  }
  return (await r.json()) as T;
}

type Stats = { priceChange?: number; buyVolume?: number; sellVolume?: number; numTraders?: number; holderChange?: number };
/** A token from Jupiter's Tokens API v2. */
export type JupToken = {
  id: string; name: string; symbol: string; icon?: string | null; decimals: number;
  tokenProgram?: string; holderCount?: number | null; circSupply?: number | null; totalSupply?: number | null;
  fdv?: number | null; mcap?: number | null; usdPrice?: number | null; liquidity?: number | null;
  stats24h?: Stats | null; firstPool?: { id: string; createdAt: string } | null;
  audit?: { mintAuthorityDisabled?: boolean; freezeAuthorityDisabled?: boolean; topHoldersPercentage?: number; devMints?: number } | null;
  organicScore?: number | null; organicScoreLabel?: string | null; isVerified?: boolean | null; tags?: string[] | null;
  dev?: string | null; website?: string | null; twitter?: string | null;
};

export type JupPrice = { usdPrice: number; priceChange24h?: number | null; decimals?: number; liquidity?: number };

/** Search by name, symbol, or mint(s) (comma-separated, up to 100). */
export const jupSearch = (q: string) => jup<JupToken[]>(`/tokens/v2/search?query=${encodeURIComponent(q)}`, 60);

/** Metadata for many mints at once (batched in 100s). */
export async function jupTokens(mints: string[]): Promise<Record<string, JupToken>> {
  const out: Record<string, JupToken> = {};
  const uniq = Array.from(new Set(mints));
  for (let i = 0; i < uniq.length; i += 100) {
    const list = await jupSearch(uniq.slice(i, i + 100).join(",")).catch(() => [] as JupToken[]);
    for (const t of list) out[t.id] = t;
  }
  return out;
}

export type JupTopList = "toporganicscore" | "toptraded" | "toptrending";
export const jupTop = (list: JupTopList, limit = 50) => jup<JupToken[]>(`/tokens/v2/${list}/24h?limit=${limit}`, 120);

/** USD prices for up to 50 mints per request. */
export async function jupPrices(mints: string[]): Promise<Record<string, JupPrice>> {
  const out: Record<string, JupPrice> = {};
  const uniq = Array.from(new Set(mints));
  await Promise.all(Array.from({ length: Math.ceil(uniq.length / 50) }, (_, k) => uniq.slice(k * 50, k * 50 + 50)).map(async (chunk) => {
    const r = await jup<Record<string, JupPrice | null>>(`/price/v3?ids=${chunk.join(",")}`, 30).catch(() => ({}) as Record<string, JupPrice | null>);
    for (const [k, v] of Object.entries(r)) if (v?.usdPrice) out[k] = v;
  }));
  return out;
}

// ───────────── swaps ─────────────
export type JupQuote = {
  inputMint: string; inAmount: string; outputMint: string; outAmount: string; otherAmountThreshold: string;
  swapMode: string; slippageBps: number; priceImpactPct: string;
  routePlan: { swapInfo: { label?: string; inputMint: string; outputMint: string }; percent: number }[];
};

export const jupQuote = (inputMint: string, outputMint: string, amount: bigint, slippageBps: number) =>
  jup<JupQuote>(`/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${slippageBps}&restrictIntermediateTokens=true`, 0);

/** An unsigned, base64 VersionedTransaction for the quote, with the user as fee payer. */
export const jupSwapTx = (quote: JupQuote, userPublicKey: string) =>
  jup<{ swapTransaction: string; lastValidBlockHeight: number }>("/swap/v1/swap", 0, {
    method: "POST",
    body: JSON.stringify({ quoteResponse: quote, userPublicKey, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true, dynamicSlippage: false, prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 2_000_000, priorityLevel: "high" } } }),
  });
