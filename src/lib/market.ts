/** Token discovery and prices on Solana: Jupiter's token and price APIs, with CoinGecko as a SOL fallback. */
import { NATIVE, NATIVE_SYMBOL, NATIVE_NAME, NATIVE_DECIMALS, NATIVE_ICON, COINGECKO_ID, TOKEN_LIST, isBase58Address } from "./constants";
import { jupSearch, jupTop, jupPrices, type JupToken, type JupTopList } from "./jupiter";

export type Token = {
  id: string; // mint address; NATIVE (the wrapped-SOL mint) stands for SOL
  symbol: string; name: string; decimals: number; icon?: string;
  usdPrice?: number | null; change24h?: number | null; mcap?: number | null; volume24h?: number | null;
  holderCount?: number | null; totalSupply?: number | null; liquidity?: number | null;
  isListed?: boolean; organicScore?: number | null; tags?: string[];
};

export const NATIVE_TOKEN: Token = { id: NATIVE, symbol: NATIVE_SYMBOL, name: NATIVE_NAME, decimals: NATIVE_DECIMALS, icon: NATIVE_ICON, isListed: true };

export function fromJup(t: JupToken): Token {
  const native = t.id === NATIVE;
  const s = t.stats24h;
  return {
    id: t.id, symbol: native ? NATIVE_SYMBOL : t.symbol, name: native ? NATIVE_NAME : t.name, decimals: t.decimals,
    icon: t.icon ?? undefined, usdPrice: t.usdPrice ?? null, change24h: s?.priceChange ?? null,
    mcap: t.mcap ?? null, volume24h: s ? (s.buyVolume ?? 0) + (s.sellVolume ?? 0) : null,
    holderCount: t.holderCount ?? null, totalSupply: t.totalSupply ?? null, liquidity: t.liquidity ?? null,
    isListed: !!t.isVerified || TOKEN_LIST.some((x) => x.address === t.id), organicScore: t.organicScore ?? null, tags: t.tags ?? [],
  };
}

// ───────────── SOL price ─────────────
export async function nativePrice(): Promise<{ usdPrice: number; change24h: number | null } | null> {
  const j = await jupPrices([NATIVE]).catch(() => ({}) as Awaited<ReturnType<typeof jupPrices>>);
  if (j[NATIVE]) return { usdPrice: j[NATIVE].usdPrice, change24h: j[NATIVE].priceChange24h ?? null };
  try {
    const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${COINGECKO_ID}&vs_currencies=usd&include_24hr_change=true`, { next: { revalidate: 60 } });
    if (r.ok) {
      const c = (await r.json()) as Record<string, { usd: number; usd_24h_change?: number }>;
      if (c[COINGECKO_ID]?.usd) return { usdPrice: c[COINGECKO_ID].usd, change24h: c[COINGECKO_ID].usd_24h_change ?? null };
    }
  } catch { /* none */ }
  return null;
}

export type PriceMap = Record<string, { usdPrice: number; change24h?: number }>;

/** USD prices keyed by mint. */
export async function getPrices(ids: string[]): Promise<PriceMap> {
  const uniq = Array.from(new Set(ids.filter(isBase58Address)));
  const out: PriceMap = {};
  const j = await jupPrices(uniq).catch(() => ({}) as Awaited<ReturnType<typeof jupPrices>>);
  for (const [k, v] of Object.entries(j)) out[k] = { usdPrice: v.usdPrice, change24h: v.priceChange24h ?? undefined };
  if (uniq.includes(NATIVE) && !out[NATIVE]) {
    const p = await nativePrice();
    if (p) out[NATIVE] = { usdPrice: p.usdPrice, change24h: p.change24h ?? undefined };
  }
  return out;
}

// ───────────── discovery ─────────────
export async function tokenById(id: string): Promise<Token | null> {
  if (id === NATIVE || /^(sol|native)$/i.test(id)) {
    const hit = (await jupSearch(NATIVE).catch(() => [])).find((t) => t.id === NATIVE);
    if (hit) return fromJup(hit);
    const p = await nativePrice();
    return { ...NATIVE_TOKEN, usdPrice: p?.usdPrice ?? null, change24h: p?.change24h ?? null };
  }
  if (!isBase58Address(id)) return null;
  const hit = (await jupSearch(id).catch(() => [])).find((t) => t.id === id);
  if (hit) return fromJup(hit);
  // Unknown to Jupiter: read the mint from the chain.
  const { tokenMeta } = await import("./chain");
  const m = await tokenMeta(id);
  if (!m) return null;
  const price = (await getPrices([m.address]))[m.address]?.usdPrice ?? null;
  return { id: m.address, symbol: m.symbol, name: m.name, decimals: m.decimals, icon: m.icon, usdPrice: price, totalSupply: m.supply ?? null, isListed: TOKEN_LIST.some((x) => x.address === m.address) };
}

export async function searchTokens(query: string): Promise<Token[]> {
  const q = query.trim().replace(/^\$/, "");
  if (!q) return topTokens("top", 20);
  if (isBase58Address(q) && q.length >= 32) { const t = await tokenById(q); return t ? [t] : []; }
  const ql = q.toLowerCase();
  const results: Token[] = [];
  for (const t of TOKEN_LIST) if (t.symbol.toLowerCase().includes(ql) || t.name.toLowerCase().includes(ql)) results.push({ id: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals, icon: t.icon, isListed: true });
  const hits = await jupSearch(q).catch(() => [] as JupToken[]);
  for (const t of hits) if (!results.some((r) => r.id === t.id)) results.push(fromJup(t));
  // exact symbol first, then verified, then by liquidity
  return results.sort((a, b) =>
    Number(b.symbol.toLowerCase() === ql) - Number(a.symbol.toLowerCase() === ql) ||
    Number(!!b.isListed) - Number(!!a.isListed) ||
    (b.liquidity ?? 0) - (a.liquidity ?? 0)).slice(0, 25);
}

export type TopSort = "top" | "volume" | "trending";
const LISTS: Record<TopSort, JupTopList> = { top: "toporganicscore", volume: "toptraded", trending: "toptrending" };

export async function topTokens(sort: TopSort = "top", limit = 30): Promise<Token[]> {
  const list = (await jupTop(LISTS[sort] ?? "toporganicscore", Math.min(100, limit + 5))).map(fromJup);
  const sol = list.find((t) => t.id === NATIVE) ?? (await tokenById(NATIVE)) ?? NATIVE_TOKEN;
  return [sol, ...list.filter((t) => t.id !== NATIVE)].slice(0, limit + 1);
}

export async function nativeHistory(days: number): Promise<{ t: number; p: number }[]> {
  const r = await fetch(`https://api.coingecko.com/api/v3/coins/${COINGECKO_ID}/market_chart?vs_currency=usd&days=${days}&interval=daily`, { next: { revalidate: 1800 } });
  if (!r.ok) throw new Error("Price history unavailable right now.");
  const j = (await r.json()) as { prices: [number, number][] };
  return j.prices.map(([t, p]) => ({ t, p }));
}
