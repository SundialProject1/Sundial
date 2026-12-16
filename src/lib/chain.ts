/** Server-side Solana access: RPC with fallbacks, token metadata, portfolios, activity, transactions. */
import { Connection, PublicKey, type ParsedTransactionWithMeta, type ParsedAccountData } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import bs58 from "bs58";
import { SERVER_RPC_URLS, NATIVE, NATIVE_SYMBOL, NATIVE_NAME, NATIVE_DECIMALS, NATIVE_ICON, STABLE_SYMBOLS, isLstSymbol, isBase58Address, TOKEN_LIST, LAMPORTS_PER_SOL } from "./constants";
import { jupTokens, type JupToken } from "./jupiter";
import { getPrices } from "./market";
import { PROGRAMS, DEXES, programLabel } from "./programs";

export { PROGRAMS, programLabel };

const conns = new Map<string, Connection>();
const connFor = (url: string) => { let c = conns.get(url); if (!c) { c = new Connection(url, { commitment: "confirmed", disableRetryOnRateLimit: true }); conns.set(url, c); } return c; };

/** The primary connection. */
export function client(): Connection { return connFor(SERVER_RPC_URLS[0]); }

/** Run an RPC call against each configured endpoint in turn until one answers. */
export async function rpc<T>(fn: (c: Connection) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const url of SERVER_RPC_URLS) {
    try { return await fn(connFor(url)); } catch (e) { last = e; }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export function isValidAddress(a: string | null | undefined): boolean {
  if (!isBase58Address(a)) return false;
  try { new PublicKey(a); return true; } catch { return false; }
}
export function isTxSig(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(s)) return false;
  try { return bs58.decode(s).length === 64; } catch { return false; }
}
export const isNative = (id: string) => id === NATIVE || /^(sol|native)$/i.test(id);


// ───────────── token metadata ─────────────
export type TokenMeta = {
  address: string; symbol: string; name: string; decimals: number; icon?: string; programId: string;
  supply?: number; mintAuthority?: string | null; freezeAuthority?: string | null; jup?: JupToken;
};

const metaCache = new Map<string, { at: number; m: TokenMeta }>();
/** Mint metadata: decimals and authorities from the chain, name/symbol/icon from Jupiter (cached ~5 min). */
export async function tokenMeta(mint: string): Promise<TokenMeta | null> {
  if (!isValidAddress(mint)) return null;
  const hit = metaCache.get(mint);
  if (hit && Date.now() - hit.at < 300_000) return hit.m;
  const [info, jt] = await Promise.all([
    rpc((c) => c.getParsedAccountInfo(new PublicKey(mint))).catch(() => null),
    jupTokens([mint]).then((r) => r[mint]).catch(() => undefined),
  ]);
  const acct = info?.value;
  const parsed = acct && "parsed" in (acct.data as object) ? (acct.data as ParsedAccountData) : null;
  const listed = TOKEN_LIST.find((t) => t.address === mint);
  if (!parsed || parsed.parsed?.type !== "mint") {
    if (!jt && !listed) return null;
    const m: TokenMeta = { address: mint, symbol: jt?.symbol ?? listed!.symbol, name: jt?.name ?? listed!.name, decimals: jt?.decimals ?? listed!.decimals, icon: jt?.icon ?? listed?.icon, programId: jt?.tokenProgram ?? TOKEN_PROGRAM_ID.toBase58(), jup: jt };
    metaCache.set(mint, { at: Date.now(), m });
    return m;
  }
  const p = parsed.parsed.info as { decimals: number; supply: string; mintAuthority: string | null; freezeAuthority: string | null };
  const m: TokenMeta = {
    address: mint, symbol: jt?.symbol ?? listed?.symbol ?? mint.slice(0, 4), name: jt?.name ?? listed?.name ?? "Unknown token",
    decimals: p.decimals, icon: jt?.icon ?? listed?.icon ?? undefined, programId: acct!.owner.toBase58(),
    supply: Number(p.supply) / 10 ** p.decimals, mintAuthority: p.mintAuthority, freezeAuthority: p.freezeAuthority, jup: jt,
  };
  metaCache.set(mint, { at: Date.now(), m });
  return m;
}

// ───────────── token accounts ─────────────
export type TokenAccount = { pubkey: string; mint: string; owner: string; programId: string; raw: bigint; decimals: number; amount: number; delegate: string | null; delegatedRaw: bigint; state: string; isNative: boolean };

export async function tokenAccounts(owner: string): Promise<TokenAccount[]> {
  const o = new PublicKey(owner);
  const lists = await Promise.all([TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].map((programId) =>
    rpc((c) => c.getParsedTokenAccountsByOwner(o, { programId })).then((r) => r.value.map((a) => ({ a, programId: programId.toBase58() }))).catch((e) => { if (programId === TOKEN_PROGRAM_ID) throw e; return []; })));
  return lists.flat().map(({ a, programId }) => {
    const i = (a.account.data as ParsedAccountData).parsed.info as { mint: string; owner: string; tokenAmount: { amount: string; decimals: number; uiAmount: number | null }; delegate?: string; delegatedAmount?: { amount: string }; state: string; isNative: boolean };
    return { pubkey: a.pubkey.toBase58(), mint: i.mint, owner: i.owner, programId, raw: BigInt(i.tokenAmount.amount), decimals: i.tokenAmount.decimals, amount: Number(i.tokenAmount.amount) / 10 ** i.tokenAmount.decimals, delegate: i.delegate ?? null, delegatedRaw: BigInt(i.delegatedAmount?.amount ?? "0"), state: i.state, isNative: i.isNative };
  });
}

// ───────────── portfolio ─────────────
export type Holding = {
  id: string; symbol: string; name: string; icon?: string; decimals: number;
  amount: number; raw: string; usdPrice: number | null; usdValue: number;
  change24h?: number; kind: "native" | "stable" | "lst" | "token"; verified?: boolean;
};

export type Portfolio = {
  address: string; totalUsd: number; native: number; nativeUsd: number; holdings: Holding[];
  byKind: { tokens: number; stables: number; staked: number }; emptyAccounts: number; fetchedAt: number; source: "rpc";
};

const kindOf = (symbol: string, tags?: string[] | null): Holding["kind"] =>
  tags?.includes("stable") || STABLE_SYMBOLS.has(symbol.toUpperCase()) ? "stable" : tags?.includes("lst") || isLstSymbol(symbol) ? "lst" : "token";

export async function getPortfolio(address: string): Promise<Portfolio> {
  if (!isValidAddress(address)) throw new Error("Not a valid Solana address.");
  const owner = new PublicKey(address);
  const [lamports, accts] = await Promise.all([rpc((c) => c.getBalance(owner)), tokenAccounts(address)]);

  // Merge accounts per mint (a wallet can hold several accounts for one mint).
  const byMint = new Map<string, { raw: bigint; decimals: number }>();
  let emptyAccounts = 0;
  for (const a of accts) {
    if (a.raw === BigInt(0)) { emptyAccounts++; continue; }
    const cur = byMint.get(a.mint);
    byMint.set(a.mint, { raw: (cur?.raw ?? BigInt(0)) + a.raw, decimals: a.decimals });
  }
  const mints = Array.from(byMint.keys());
  const [meta, prices] = await Promise.all([jupTokens(mints), getPrices([NATIVE, ...mints])]);

  const native = lamports / LAMPORTS_PER_SOL;
  const np = prices[NATIVE];
  const holdings: Holding[] = [
    { id: NATIVE, symbol: NATIVE_SYMBOL, name: NATIVE_NAME, decimals: NATIVE_DECIMALS, amount: native, raw: String(lamports), usdPrice: np?.usdPrice ?? null, usdValue: np ? native * np.usdPrice : 0, change24h: np?.change24h, kind: "native" as const, icon: NATIVE_ICON, verified: true },
    ...mints.map((mint) => {
      const { raw, decimals } = byMint.get(mint)!;
      const m = meta[mint];
      const listed = TOKEN_LIST.find((t) => t.address === mint);
      const symbol = m?.symbol ?? listed?.symbol ?? mint.slice(0, 4) + "…";
      const amount = Number(raw) / 10 ** decimals;
      const p = prices[mint];
      // "SOL" here means a wrapped-SOL token account; label it so it isn't confused with native SOL.
      const sym = mint === NATIVE ? "wSOL" : symbol;
      return { id: mint, symbol: sym, name: mint === NATIVE ? "Wrapped SOL" : m?.name ?? listed?.name ?? "Unknown token", icon: m?.icon ?? listed?.icon ?? undefined, decimals, amount, raw: raw.toString(), usdPrice: p?.usdPrice ?? null, usdValue: p ? amount * p.usdPrice : 0, change24h: p?.change24h, kind: kindOf(symbol, m?.tags), verified: !!m?.isVerified };
    }),
  ].sort((a, b) => (a.kind === "native" ? -1 : b.kind === "native" ? 1 : b.usdValue - a.usdValue));

  const sum = (f: (h: Holding) => boolean) => holdings.filter(f).reduce((s, h) => s + h.usdValue, 0);
  return {
    address, native, nativeUsd: holdings[0].usdValue, holdings, source: "rpc", fetchedAt: Date.now(), emptyAccounts,
    totalUsd: sum(() => true),
    byKind: { tokens: sum((h) => h.kind === "token" || h.kind === "native"), stables: sum((h) => h.kind === "stable"), staked: sum((h) => h.kind === "lst") },
  };
}

// ───────────── transaction parsing ─────────────
function programsOf(tx: ParsedTransactionWithMeta): string[] {
  const ids = new Set<string>();
  for (const ix of tx.transaction.message.instructions) ids.add(ix.programId.toBase58());
  for (const inner of tx.meta?.innerInstructions ?? []) for (const ix of inner.instructions) ids.add(ix.programId.toBase58());
  return Array.from(ids);
}

/** A short human label: "Swap · Jupiter", "SOL transfer", "Token transfer"… */
export function describeTx(tx: ParsedTransactionWithMeta): string {
  const top = tx.transaction.message.instructions.map((ix) => ix.programId.toBase58()).filter((p) => PROGRAMS[p] !== "Compute Budget");
  const labels = programsOf(tx).map((p) => PROGRAMS[p]);
  const dex = labels.find((l) => l && DEXES.has(l));
  if (dex) return `Swap · ${dex}`;
  const names = top.map((p) => PROGRAMS[p] ?? null);
  if (names.every((n) => n === "System")) {
    const ix = tx.transaction.message.instructions.find((i) => "parsed" in i && (i as { parsed?: { type?: string } }).parsed?.type);
    const t = ix && "parsed" in ix ? (ix.parsed as { type?: string }).type : null;
    return t === "transfer" ? "SOL transfer" : t ? `System · ${t}` : "System";
  }
  if (names.some((n) => n === "SPL Token" || n === "Token-2022")) {
    const types = tx.transaction.message.instructions.flatMap((i) => ("parsed" in i ? [(i.parsed as { type?: string }).type] : []));
    if (types.includes("closeAccount")) return types.includes("syncNative") ? "Wrap SOL" : "Close account";
    if (types.includes("revoke")) return "Revoke delegate";
    if (types.includes("approve") || types.includes("approveChecked")) return "Approve delegate";
    return "Token transfer";
  }
  if (names.includes("Associated Token")) return "Token transfer";
  if (names.includes("Stake")) return "Stake";
  const first = top.find((p) => PROGRAMS[p] !== "Memo") ?? top[0];
  return first ? PROGRAMS[first] ?? `Program ${first.slice(0, 4)}…${first.slice(-4)}` : "Transaction";
}

// ───────────── activity ─────────────
export type TxSummary = { hash: string; slot: number; timestamp: number | null; err: boolean; method: string | null; solChange: number | null; fee: number | null };

export async function getRecentTransactions(address: string, limit = 25): Promise<TxSummary[]> {
  if (!isValidAddress(address)) throw new Error("Not a valid Solana address.");
  const sigs = await rpc((c) => c.getSignaturesForAddress(new PublicKey(address), { limit }));
  const parsed = await rpc((c) => c.getParsedTransactions(sigs.map((s) => s.signature), { maxSupportedTransactionVersion: 0, commitment: "confirmed" })).catch(() => sigs.map(() => null));
  return sigs.map((s, i) => {
    const tx = parsed[i];
    let solChange: number | null = null;
    if (tx?.meta) {
      const idx = tx.transaction.message.accountKeys.findIndex((k) => k.pubkey.toBase58() === address);
      if (idx >= 0) solChange = (tx.meta.postBalances[idx] - tx.meta.preBalances[idx]) / LAMPORTS_PER_SOL;
    }
    return { hash: s.signature, slot: s.slot, timestamp: s.blockTime ? s.blockTime * 1000 : null, err: !!s.err, method: tx ? describeTx(tx) : s.memo ? "Memo" : null, solChange, fee: tx?.meta ? tx.meta.fee / LAMPORTS_PER_SOL : null };
  });
}

// ───────────── single transaction ─────────────
export type BalanceMove = { account: string; change: number };
export type TokenMove = { owner: string; mint: string; symbol: string; change: number };
export type TxDetail = {
  hash: string; slot: number; timestamp: number | null; err: boolean; errText: string | null; feePayer: string; signers: string[];
  fee: number; computeUnits: number | null; version: string; summary: string; programs: { id: string; label: string | null }[];
  solMoves: BalanceMove[]; tokenMoves: TokenMove[]; logCount: number; logs: string[];
};

export async function getTransaction(sig: string): Promise<TxDetail | null> {
  if (!isTxSig(sig)) throw new Error("Not a valid transaction signature.");
  const tx = await rpc((c) => c.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }));
  if (!tx) return null;
  const keys = tx.transaction.message.accountKeys;
  const meta = tx.meta;

  const solMoves: BalanceMove[] = [];
  if (meta) keys.forEach((k, i) => {
    const d = meta.postBalances[i] - meta.preBalances[i];
    if (d !== 0) solMoves.push({ account: k.pubkey.toBase58(), change: d / LAMPORTS_PER_SOL });
  });

  // Token balance changes, keyed by owner + mint.
  const delta = new Map<string, { owner: string; mint: string; change: number }>();
  const add = (b: { owner?: string; mint: string; accountIndex: number; uiTokenAmount: { uiAmount: number | null; amount: string; decimals: number } }, sign: 1 | -1) => {
    const owner = b.owner ?? keys[b.accountIndex]?.pubkey.toBase58() ?? "?";
    const key = owner + ":" + b.mint;
    const cur = delta.get(key) ?? { owner, mint: b.mint, change: 0 };
    cur.change += sign * (Number(b.uiTokenAmount.amount) / 10 ** b.uiTokenAmount.decimals);
    delta.set(key, cur);
  };
  for (const b of meta?.preTokenBalances ?? []) add(b, -1);
  for (const b of meta?.postTokenBalances ?? []) add(b, 1);
  const moved = Array.from(delta.values()).filter((m) => Math.abs(m.change) > 1e-12);
  const meta2 = await jupTokens(Array.from(new Set(moved.map((m) => m.mint)))).catch(() => ({}) as Record<string, JupToken>);
  const tokenMoves: TokenMove[] = moved.map((m) => ({ ...m, symbol: m.mint === NATIVE ? "wSOL" : meta2[m.mint]?.symbol ?? m.mint.slice(0, 4) + "…" }));

  return {
    hash: sig, slot: tx.slot, timestamp: tx.blockTime ? tx.blockTime * 1000 : null,
    err: !!meta?.err, errText: meta?.err ? JSON.stringify(meta.err) : null,
    feePayer: keys[0]?.pubkey.toBase58() ?? "", signers: keys.filter((k) => k.signer).map((k) => k.pubkey.toBase58()),
    fee: (meta?.fee ?? 0) / LAMPORTS_PER_SOL, computeUnits: meta?.computeUnitsConsumed ?? null, version: String(tx.version ?? "legacy"),
    summary: describeTx(tx), programs: programsOf(tx).map((id) => ({ id, label: programLabel(id) })),
    solMoves, tokenMoves, logCount: meta?.logMessages?.length ?? 0, logs: (meta?.logMessages ?? []).slice(0, 60),
  };
}
