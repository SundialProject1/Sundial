/**
 * Sundial tool registry. Every agent capability lives here, shared by the
 * chat loop (Claude tool use), the offline intent router, and the MCP endpoint.
 * Tools never sign anything: "prepare_*" tools return unsigned Solana transactions
 * that the user approves in their own wallet.
 */
import { z } from "zod";
import { PublicKey, type ParsedAccountData } from "@solana/web3.js";
import { NATIVE, NATIVE_SYMBOL, CHAIN_ID, CHAIN_NAME, BASE_FEE_NATIVE, DEX_NAME, EXPLORER, EXPLORER_ACCOUNT, FAUCET_URL, NETWORK, LAMPORTS_PER_SOL, SERVER_RPC_URLS, PUBLIC_RPC } from "./constants";
import { getPrices, searchTokens, topTokens, tokenById, nativePrice, nativeHistory, NATIVE_TOKEN, type Token, type TopSort } from "./market";
import { rpc, getPortfolio, getRecentTransactions, getTransaction, isValidAddress, isTxSig, isNative, tokenMeta, tokenAccounts, programLabel, type TokenAccount } from "./chain";
import { getQuote, buildSwapSteps } from "./dex";
import { pack, solTransferGroup, splTransferGroup, feeGroup, wrapGroup, unwrapGroup, revokeGroup, closeGroup, RENT_EXEMPT_MIN_LAMPORTS, TOKEN_ACCOUNT_RENT_SOL, type IxGroup } from "./txbuild";
import { fmtNum, fmtUsd, short, uid } from "./format";
import { buildReport } from "./report";
import { createLimitOrder, activeLimitOrders, cancelLimitOrders, LIMIT_MIN_USD } from "./limit";
import type { PendingAction, TxRequest } from "./actions";

export type { PendingAction, TxRequest };
export type ToolContext = { wallet?: string | null };
export type ToolResult = { text: string; data?: unknown; action?: PendingAction; isError?: boolean };

type ToolDef<S extends z.ZodTypeAny> = {
  name: string;
  description: string;
  schema: S;
  readOnly: boolean;
  run: (input: z.infer<S>, ctx: ToolContext) => Promise<ToolResult>;
};

function def<S extends z.ZodTypeAny>(t: ToolDef<S>) { return t as ToolDef<z.ZodTypeAny>; }

// ───────────── helpers ─────────────
export async function resolveToken(ref: string): Promise<Token> {
  const r = ref.trim().replace(/^\$/, "");
  if (/^(sol|native|wsol|solana)$/i.test(r) || isNative(r)) return (await tokenById(NATIVE)) ?? NATIVE_TOKEN;
  if (isValidAddress(r)) {
    const t = await tokenById(r);
    if (t) return t;
    throw new Error(`No SPL token mint found at ${r}`);
  }
  const hits = await searchTokens(r);
  if (!hits.length) throw new Error(`No token matches "${ref}" on ${CHAIN_NAME}`);
  const exact = hits.filter((h) => h.symbol.toLowerCase() === r.toLowerCase());
  // Prefer verified tokens among exact symbol matches: many scam tokens copy popular tickers.
  const pick = (exact.length ? exact.sort((a, b) => Number(!!b.isListed) - Number(!!a.isListed) || (b.liquidity ?? 0) - (a.liquidity ?? 0)) : hits)[0];
  return pick;
}

/** Human amount → base units, without floating-point drift. */
export function toRaw(amount: number, decimals: number): bigint {
  const [i, f = ""] = amount.toFixed(Math.min(decimals, 12)).split(".");
  return BigInt(i + (f + "0".repeat(decimals)).slice(0, decimals));
}
export const fromRaw = (raw: bigint, decimals: number) => Number(raw) / 10 ** decimals;

function tokenLine(t: Token) {
  const parts = [`${t.symbol} (${t.name})`, isNative(t.id) ? "native coin" : `mint ${t.id}`];
  if (t.usdPrice != null) parts.push(`price ${fmtUsd(t.usdPrice)}`);
  if (t.change24h != null) parts.push(`24h ${fmtPctOpt(t.change24h)}`);
  if (t.mcap) parts.push(`mcap ${fmtUsd(t.mcap, { compact: true })}`);
  if (t.liquidity) parts.push(`liquidity ${fmtUsd(t.liquidity, { compact: true })}`);
  if (t.holderCount) parts.push(`${fmtNum(t.holderCount, 0)} holders`);
  if (t.isListed) parts.push("verified");
  return parts.join(" · ");
}

function needWallet(ctx: ToolContext): string {
  if (!ctx.wallet || !isValidAddress(ctx.wallet)) throw new Error("No wallet connected. Ask the user to connect a wallet first (top-right Connect button).");
  return ctx.wallet;
}

/** Balance of a token for an owner, and the largest account holding it (the transfer source). */
async function holdingOf(t: Token, owner: string): Promise<{ raw: bigint; source?: TokenAccount; programId?: string }> {
  if (isNative(t.id)) return { raw: BigInt(await rpc((c) => c.getBalance(new PublicKey(owner)))) };
  const accts = (await tokenAccounts(owner)).filter((a) => a.mint === t.id);
  const source = accts.sort((a, b) => (b.raw > a.raw ? 1 : b.raw < a.raw ? -1 : 0))[0];
  return { raw: accts.reduce((s, a) => s + a.raw, BigInt(0)), source, programId: source?.programId };
}

async function requireBalance(t: Token, owner: string, raw: bigint) {
  const h = await holdingOf(t, owner).catch(() => null);
  if (h && h.raw < raw) throw new Error(`Not enough ${t.symbol}: the wallet holds ${fmtNum(fromRaw(h.raw, t.decimals))} but this needs ${fmtNum(fromRaw(raw, t.decimals))}.`);
  return h;
}

/** What kind of account a recipient is, so tokens don't get sent somewhere unrecoverable. */
async function recipientCheck(to: string): Promise<{ exists: boolean; lamports: number; note: string | null }> {
  const info = await rpc((c) => c.getParsedAccountInfo(new PublicKey(to))).catch(() => null);
  const a = info?.value;
  if (!a) return { exists: false, lamports: 0, note: PublicKey.isOnCurve(new PublicKey(to).toBytes()) ? "The recipient address has never been used on-chain." : "The recipient is a program-derived address, not a regular wallet." };
  const owner = a.owner.toBase58();
  const parsed = "parsed" in (a.data as object) ? (a.data as ParsedAccountData).parsed : null;
  if (owner === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" || owner === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb") {
    const kind = parsed?.type === "mint" ? "a token mint" : "a token account";
    throw new Error(`That address is ${kind}, not a wallet. Ask the recipient for their wallet address.`);
  }
  if (a.executable) throw new Error("That address is a program, not a wallet. Funds sent there are usually lost.");
  return { exists: true, lamports: a.lamports, note: owner !== "11111111111111111111111111111111" ? `The recipient is an account owned by ${programLabel(owner) ?? short(owner, 6)}, not a plain wallet.` : null };
}

const action = (a: Omit<PendingAction, "id" | "chainId">): PendingAction => ({ ...a, id: uid("act_"), chainId: CHAIN_ID });
const notSent = "The user must now approve it in their wallet. It is NOT sent yet. Do not claim it was executed.";
const prompts = (n: number) => (n > 1 ? ` Your wallet will ask ${n} times.` : "");

// ───────────── tools ─────────────
export const TOOLS = [
  def({
    name: "get_prices",
    description: `Get USD prices and 24h change for tokens on ${CHAIN_NAME}. Accepts symbols (SOL, USDC, JUP) or mint addresses.`,
    readOnly: true,
    schema: z.object({ tokens: z.array(z.string()).min(1).max(20).describe("Symbols or mint addresses") }),
    run: async ({ tokens }) => {
      const resolved = await Promise.all(tokens.map((t) => resolveToken(t).catch(() => null)));
      const found = resolved.filter(Boolean) as Token[];
      const prices = await getPrices(found.map((t) => t.id));
      const rows = found.map((t) => ({ symbol: t.symbol, name: t.name, id: t.id, usdPrice: prices[t.id]?.usdPrice ?? t.usdPrice ?? null, change24h: prices[t.id]?.change24h ?? t.change24h ?? null }));
      const missing = tokens.filter((_, i) => !resolved[i]);
      const text = rows.map((r) => `${r.symbol}: ${r.usdPrice == null ? "no price source" : fmtUsd(r.usdPrice)}${r.change24h != null ? ` (24h ${fmtPctOpt(r.change24h)})` : ""}`).join("\n") + (missing.length ? `\nNot found: ${missing.join(", ")}` : "");
      return { text: text || "No prices found.", data: { rows, missing } };
    },
  }),
  def({
    name: "search_tokens",
    description: `Search SPL tokens on ${CHAIN_NAME} by name, symbol, or mint address. Returns matches with price, liquidity, holders, and whether Jupiter marks them verified. Many tokens share tickers: check the mint.`,
    readOnly: true,
    schema: z.object({ query: z.string().min(1), limit: z.number().int().min(1).max(20).optional() }),
    run: async ({ query, limit }) => {
      const hits = (await searchTokens(query)).slice(0, limit ?? 8);
      if (!hits.length) return { text: `No tokens match "${query}".`, data: { hits: [] } };
      return { text: hits.map(tokenLine).join("\n"), data: { hits } };
    },
  }),
  def({
    name: "top_tokens",
    description: `List top tokens on ${CHAIN_NAME} over the last 24h: "top" (highest organic activity, default), "volume" (most traded), or "trending".`,
    readOnly: true,
    schema: z.object({ sort: z.enum(["top", "volume", "trending"]).optional(), limit: z.number().int().min(1).max(30).optional() }),
    run: async ({ sort, limit }) => {
      const list = await topTokens((sort ?? "top") as TopSort, limit ?? 10);
      return { text: list.map((t, i) => `${i + 1}. ${tokenLine(t)}`).join("\n"), data: { list } };
    },
  }),
  def({
    name: "token_report",
    description: "Deep report on one token: price, market cap, liquidity, holders, top-holder concentration, mint and freeze authority, age, verification, and plain-language risk flags. Use before trading anything unfamiliar.",
    readOnly: true,
    schema: z.object({ token: z.string().describe("Symbol or mint address") }),
    run: async ({ token }) => {
      const t = await resolveToken(token);
      if (isNative(t.id)) {
        return { text: `${tokenLine(t)}\nSOL is Solana's native coin. It pays transaction fees and rent, and is staked to secure the network.`, data: { token: t, flags: [], ageDays: null, audit: null } };
      }
      const m = await tokenMeta(t.id);
      const j = m?.jup;
      const ageDays = j?.firstPool?.createdAt ? Math.max(0, Math.floor((Date.now() - Date.parse(j.firstPool.createdAt)) / 86_400_000)) : null;
      const mintAuth = m ? m.mintAuthority != null : j?.audit?.mintAuthorityDisabled === false;
      const freezeAuth = m ? m.freezeAuthority != null : j?.audit?.freezeAuthorityDisabled === false;
      const top = j?.audit?.topHoldersPercentage ?? null;
      const isToken2022 = m?.programId === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
      const flags: string[] = [];
      if (!t.isListed) flags.push("not verified by Jupiter");
      if (mintAuth) flags.push("mint authority is active (more can be minted)");
      if (freezeAuth) flags.push("freeze authority is active (holders' tokens can be frozen)");
      if (t.liquidity != null && t.liquidity < 20_000) flags.push(`thin liquidity (${fmtUsd(t.liquidity, { compact: true })})`);
      if (ageDays != null && ageDays < 3) flags.push(`very new (${ageDays} day${ageDays === 1 ? "" : "s"} old)`);
      if (top != null && top > 50) flags.push(`top holders own ${top.toFixed(0)}% of supply`);
      if ((t.holderCount ?? 0) < 100) flags.push("few holders");
      if (t.usdPrice == null) flags.push("no price source");
      const audit = { mintAuthority: m?.mintAuthority ?? null, freezeAuthority: m?.freezeAuthority ?? null, topHoldersPct: top, organicScore: j?.organicScore ?? null, organicLabel: j?.organicScoreLabel ?? null, token2022: isToken2022, website: j?.website ?? null, twitter: j?.twitter ?? null, dev: j?.dev ?? null };
      const text = [
        tokenLine(t),
        `supply ${t.totalSupply != null ? fmtNum(t.totalSupply) : m?.supply != null ? fmtNum(m.supply) : "?"} · decimals ${t.decimals} · ${isToken2022 ? "Token-2022" : "SPL Token"} program`,
        `mint authority ${mintAuth ? "ACTIVE" : "renounced"} · freeze authority ${freezeAuth ? "ACTIVE" : "renounced"}${top != null ? ` · top holders ${top.toFixed(1)}%` : ""}${j?.organicScoreLabel ? ` · organic activity ${j.organicScoreLabel}` : ""}`,
        `age ${ageDays != null ? ageDays + "d" : "unknown"} · 24h volume ${fmtUsd(t.volume24h, { compact: true })}`,
        flags.length ? `⚠ risk flags: ${flags.join("; ")}` : "no obvious risk flags",
      ].join("\n");
      return { text, data: { token: t, flags, ageDays, audit } };
    },
  }),
  def({
    name: "get_portfolio",
    description: "Get the connected wallet's holdings (or any address's): SOL, SPL tokens, stablecoins, and liquid-staked SOL, with USD values and net worth. Also counts empty token accounts whose rent can be reclaimed.",
    readOnly: true,
    schema: z.object({ address: z.string().optional().describe("Defaults to the connected wallet") }),
    run: async ({ address }, ctx) => {
      const a = address || needWallet(ctx);
      if (!isValidAddress(a)) throw new Error("That is not a valid Solana address.");
      const p = await getPortfolio(a);
      const lines = p.holdings.slice(0, 15).map((h) => `${h.symbol}: ${fmtNum(h.amount)}${h.usdPrice ? ` ≈ ${fmtUsd(h.usdValue)} @ ${fmtUsd(h.usdPrice)}` : " (no price)"}${h.kind !== "native" ? ` · mint ${h.id}` : ""}`);
      const empty = p.emptyAccounts ? `\n${p.emptyAccounts} empty token account(s) holding ≈${fmtNum(p.emptyAccounts * TOKEN_ACCOUNT_RENT_SOL)} SOL of reclaimable rent.` : "";
      return { text: `Net worth ${fmtUsd(p.totalUsd)} across ${p.holdings.length} assets (tokens ${fmtUsd(p.byKind.tokens)}, stables ${fmtUsd(p.byKind.stables)}, staked ${fmtUsd(p.byKind.staked)}).\n${lines.join("\n")}${empty}`, data: p };
    },
  }),
  def({
    name: "recent_activity",
    description: "List recent transactions for the connected wallet (or any address) with status, type, SOL change, and signature.",
    readOnly: true,
    schema: z.object({ address: z.string().optional(), limit: z.number().int().min(1).max(50).optional() }),
    run: async ({ address, limit }, ctx) => {
      const a = address || needWallet(ctx);
      const txs = await getRecentTransactions(a, limit ?? 10).catch(() => { throw new Error(`The RPC couldn't list history right now. Full history: ${EXPLORER_ACCOUNT(a)}`); });
      if (!txs.length) return { text: "No transactions found.", data: { txs } };
      return { text: txs.map((t) => `${t.timestamp ? new Date(t.timestamp).toISOString() : "?"} ${t.err ? "FAILED" : "ok"} ${t.method ?? "transaction"}${t.solChange ? ` ${t.solChange > 0 ? "+" : ""}${fmtNum(t.solChange, 6)} SOL` : ""} ${t.hash}`).join("\n"), data: { txs } };
    },
  }),
  def({
    name: "swap_quote",
    description: `Get a swap quote (no transaction) from ${DEX_NAME}, which routes across every major Solana DEX: expected output, minimum received, price impact, and route.`,
    readOnly: true,
    schema: z.object({ input_token: z.string(), output_token: z.string(), amount: z.number().positive().describe("Amount of input token in human units, e.g. 0.5"), slippage_bps: z.number().int().min(1).max(5000).optional() }),
    run: async ({ input_token, output_token, amount, slippage_bps }) => {
      const [i, o] = await Promise.all([resolveToken(input_token), resolveToken(output_token)]);
      const q = await getQuote(i.id, o.id, toRaw(amount, i.decimals), slippage_bps ?? 50);
      const out = fromRaw(q.amountOut, o.decimals), min = fromRaw(q.minOut, o.decimals);
      return { text: `${fmtNum(amount)} ${i.symbol} → ≈ ${fmtNum(out)} ${o.symbol} (min ${fmtNum(min)}), impact ${q.priceImpactPct.toFixed(3)}%, via ${q.via}`, data: { out, min, impact: q.priceImpactPct, via: q.via, mode: q.mode, input: i, output: o } };
    },
  }),
  def({
    name: "prepare_swap",
    description: `Build an unsigned swap transaction through ${DEX_NAME} for the connected wallet. SOL is wrapped and unwrapped automatically inside the swap. The user approves in their wallet; you only prepare. Quote first if the user hasn't seen numbers.`,
    readOnly: false,
    schema: z.object({ input_token: z.string(), output_token: z.string(), amount: z.number().positive().describe("Amount of input token in human units"), slippage_bps: z.number().int().min(1).max(5000).optional() }),
    run: async ({ input_token, output_token, amount, slippage_bps }, ctx) => {
      const wallet = needWallet(ctx);
      const [i, o] = await Promise.all([resolveToken(input_token), resolveToken(output_token)]);
      const raw = toRaw(amount, i.decimals);
      await requireBalance(i, wallet, raw);
      const q = await getQuote(i.id, o.id, raw, slippage_bps ?? 50);
      const steps = await buildSwapSteps(q, wallet, i.symbol, o.symbol);
      const out = fromRaw(q.amountOut, o.decimals);
      const a = action({
        kind: "swap", steps, wallet,
        title: `Swap ${fmtNum(amount)} ${i.symbol} → ${o.symbol}`,
        summary: `You send ${fmtNum(amount)} ${i.symbol} and receive about ${fmtNum(out)} ${o.symbol}.`,
        details: { "You pay": `${fmtNum(amount)} ${i.symbol}`, "You receive": `≈ ${fmtNum(out)} ${o.symbol}`, "Minimum received": `${fmtNum(fromRaw(q.minOut, o.decimals))} ${o.symbol}`, "Price impact": `${q.priceImpactPct.toFixed(3)}%`, Slippage: `${(q.slippageBps / 100).toFixed(2)}%`, Route: q.via, ...(o.isListed || isNative(o.id) ? {} : { "Output mint": o.id }) },
      });
      return { text: `Prepared: ${a.title}. ${a.summary} ${notSent}`, action: a };
    },
  }),
  def({
    name: "prepare_transfer",
    description: `Build an unsigned transfer of SOL or any SPL token from the connected wallet to a Solana wallet address. Creates the recipient's token account if needed. The user approves it in their wallet.`,
    readOnly: false,
    schema: z.object({ to: z.string().describe("Recipient wallet address (base58)"), amount: z.number().positive(), token: z.string().optional().describe("Symbol or mint; defaults to SOL") }),
    run: async ({ to, amount, token }, ctx) => {
      const wallet = needWallet(ctx);
      if (!isValidAddress(to)) throw new Error("Recipient is not a valid Solana address.");
      if (to === wallet) throw new Error("That's the connected wallet's own address.");
      const t = await resolveToken(token || NATIVE_SYMBOL);
      const raw = toRaw(amount, t.decimals);
      const [h, rc] = await Promise.all([requireBalance(t, wallet, raw), recipientCheck(to)]);
      let group: IxGroup;
      if (isNative(t.id)) {
        if (!rc.exists && raw < BigInt(RENT_EXEMPT_MIN_LAMPORTS)) throw new Error(`The recipient account is empty, so the first transfer must be at least ${RENT_EXEMPT_MIN_LAMPORTS / LAMPORTS_PER_SOL} SOL (Solana's rent minimum).`);
        group = solTransferGroup(wallet, to, raw);
      } else {
        if (!h?.source) throw new Error(`The wallet holds no ${t.symbol}.`);
        if (h.source.raw < raw) throw new Error(`Your ${t.symbol} is split across several accounts; the largest holds ${fmtNum(h.source.amount)}. Send that much or less.`);
        group = splTransferGroup({ owner: wallet, source: h.source.pubkey, mint: t.id, to, raw, decimals: t.decimals, programId: h.source.programId });
      }
      const fee = feeGroup(wallet);
      const steps = await pack(wallet, [group, ...(fee ? [fee] : [])], () => `Send ${t.symbol}`);
      const a = action({
        kind: "transfer", steps, wallet,
        title: `Send ${fmtNum(amount)} ${t.symbol}`, summary: `Send ${fmtNum(amount)} ${t.symbol} to ${to}.${rc.note ? ` Note: ${rc.note}` : ""}`,
        details: { Amount: `${fmtNum(amount)} ${t.symbol}`, To: to, From: wallet, ...(fee ? { "Service fee": `${BASE_FEE_NATIVE} SOL (same transaction)` } : {}), ...(!isNative(t.id) ? { "Token account": "Created for the recipient if missing (≈0.002 SOL rent)" } : {}) },
      });
      return { text: `Prepared: ${a.title} to ${to}.${rc.note ? ` ${rc.note}` : ""} ${notSent}`, action: a };
    },
  }),
  def({
    name: "prepare_batch_transfer",
    description: "Send one token to many recipients at once (payroll, airdrops, splitting a bill). Transfers are packed into as few transactions as fit, usually one wallet prompt for up to ~20 SOL payouts or ~6 token payouts. Max 20 recipients.",
    readOnly: false,
    schema: z.object({
      token: z.string().optional().describe("Symbol or mint; defaults to SOL"),
      recipients: z.array(z.object({ to: z.string(), amount: z.number().positive() })).min(1).max(20),
    }),
    run: async ({ token, recipients }, ctx) => {
      const wallet = needWallet(ctx);
      const bad = recipients.filter((r) => !isValidAddress(r.to));
      if (bad.length) throw new Error(`Invalid address(es): ${bad.map((b) => b.to).join(", ")}`);
      const t = await resolveToken(token || NATIVE_SYMBOL);
      const raws = recipients.map((r) => toRaw(r.amount, t.decimals));
      const total = raws.reduce((s, r) => s + r, BigInt(0));
      const h = await requireBalance(t, wallet, total);
      if (!isNative(t.id) && (!h?.source || h.source.raw < total)) throw new Error(`Your ${t.symbol} is split across several accounts; the largest holds ${fmtNum(h?.source?.amount ?? 0)}.`);
      const checks = await Promise.all(recipients.map((r) => recipientCheck(r.to)));
      if (isNative(t.id)) {
        const low = recipients.filter((_, i) => !checks[i].exists && raws[i] < BigInt(RENT_EXEMPT_MIN_LAMPORTS));
        if (low.length) throw new Error(`These recipients have empty accounts and need at least ${RENT_EXEMPT_MIN_LAMPORTS / LAMPORTS_PER_SOL} SOL each: ${low.map((r) => r.to).join(", ")}`);
      }
      const groups = recipients.map((r, i) => isNative(t.id)
        ? solTransferGroup(wallet, r.to, raws[i], short(r.to))
        : splTransferGroup({ owner: wallet, source: h!.source!.pubkey, mint: t.id, to: r.to, raw: raws[i], decimals: t.decimals, programId: h!.source!.programId, label: short(r.to) }));
      const fee = feeGroup(wallet);
      const steps = await pack(wallet, [...groups, ...(fee ? [fee] : [])], (i, n, g) => `Send ${t.symbol} to ${g.filter((x) => x.label && x.label !== "Service fee").length} recipient(s)${n > 1 ? ` (${i + 1}/${n})` : ""}`);
      const totalHuman = fromRaw(total, t.decimals);
      const a = action({
        kind: "batch", steps, wallet,
        title: `Send ${t.symbol} to ${recipients.length} addresses`,
        summary: `${recipients.length} transfers totalling ${fmtNum(totalHuman)} ${t.symbol}, packed into ${steps.length} transaction${steps.length > 1 ? "s" : ""}.${prompts(steps.length)}`,
        details: { Token: t.symbol, Recipients: String(recipients.length), Total: `${fmtNum(totalHuman)} ${t.symbol}`, Transactions: String(steps.length), ...(fee ? { "Service fee": `${BASE_FEE_NATIVE} SOL` } : {}), ...Object.fromEntries(recipients.slice(0, 8).map((r, i) => [`#${i + 1} ${short(r.to)}`, `${fmtNum(r.amount)} ${t.symbol}`])) },
      });
      return { text: `Prepared: ${a.title}. ${a.summary} ${notSent}`, action: a };
    },
  }),
  def({
    name: "prepare_wrap",
    description: "Wrap SOL into wSOL (the SPL-token form some programs need), or unwrap wSOL back to SOL. Unwrapping closes the wSOL account and returns its whole balance. Swaps don't need this: Jupiter wraps automatically.",
    readOnly: false,
    schema: z.object({ direction: z.enum(["wrap", "unwrap"]), amount: z.number().positive().optional().describe("SOL to wrap. Ignored for unwrap, which returns the whole wSOL balance.") }),
    run: async ({ direction, amount }, ctx) => {
      const wallet = needWallet(ctx);
      if (direction === "wrap") {
        if (!amount) throw new Error("Give an amount of SOL to wrap.");
        const raw = toRaw(amount, 9);
        await requireBalance(NATIVE_TOKEN, wallet, raw);
        const steps = await pack(wallet, [wrapGroup(wallet, raw)], () => "Wrap SOL");
        const a = action({ kind: "wrap", steps, wallet, title: `Wrap ${fmtNum(amount)} SOL`, summary: `Turn ${fmtNum(amount)} SOL into ${fmtNum(amount)} wSOL.`, details: { Amount: `${fmtNum(amount)} SOL`, Rate: "1:1", Account: "Your wSOL token account (created if missing)" } });
        return { text: `Prepared: ${a.title}. ${notSent}`, action: a };
      }
      const accts = (await tokenAccounts(wallet)).filter((x) => x.mint === NATIVE);
      if (!accts.length) throw new Error("The wallet has no wSOL account to unwrap.");
      const total = accts.reduce((s, x) => s + x.amount, 0);
      const steps = await pack(wallet, accts.map((x) => unwrapGroup(wallet, x.pubkey)), () => "Unwrap wSOL");
      const a = action({ kind: "unwrap", steps, wallet, title: `Unwrap ${fmtNum(total)} wSOL`, summary: `Close your wSOL account${accts.length > 1 ? "s" : ""} and receive ${fmtNum(total)} SOL plus the account rent back.${amount && Math.abs(amount - total) > 1e-9 ? ` Solana unwraps a whole wSOL account at once, so this returns all ${fmtNum(total)} wSOL, not ${fmtNum(amount)}.` : ""}`, details: { Amount: `${fmtNum(total)} wSOL`, "Rent returned": `≈${fmtNum(accts.length * TOKEN_ACCOUNT_RENT_SOL)} SOL`, Rate: "1:1" } });
      return { text: `Prepared: ${a.title}. ${a.summary} ${notSent}`, action: a };
    },
  }),
  def({
    name: "check_delegations",
    description: "Security checkup: list token accounts where another address (a delegate) is allowed to move the wallet's tokens, the Solana equivalent of token approvals. Optionally filter by one token.",
    readOnly: true,
    schema: z.object({ token: z.string().optional(), owner: z.string().optional() }),
    run: async ({ token, owner }, ctx) => {
      const o = owner && isValidAddress(owner) ? owner : needWallet(ctx);
      const t = token ? await resolveToken(token) : null;
      const accts = (await tokenAccounts(o)).filter((a) => a.delegate && (!t || a.mint === t.id));
      if (!accts.length) return { text: `No delegations found${t ? ` for ${t.symbol}` : ""}. No other address can move ${t ? "this token" : "tokens"} from ${short(o, 6)}.`, data: { delegations: [] } };
      const meta = await Promise.all(accts.map((a) => tokenMeta(a.mint).catch(() => null)));
      const delegations = accts.map((a, i) => ({ account: a.pubkey, mint: a.mint, symbol: meta[i]?.symbol ?? short(a.mint), delegate: a.delegate!, amount: fromRaw(a.delegatedRaw, a.decimals), balance: a.amount, unlimited: a.delegatedRaw >= a.raw && a.raw > BigInt(0) }));
      return { text: delegations.map((d) => `${d.symbol}: ${short(d.delegate, 6)} may move ${d.unlimited ? "your ENTIRE balance" : fmtNum(d.amount)} ${d.symbol} (balance ${fmtNum(d.balance)})`).join("\n") + "\nRevoke any you don't recognise.", data: { delegations } };
    },
  }),
  def({
    name: "prepare_revoke",
    description: "Build a transaction that removes token delegations (revokes another address's permission to move the wallet's tokens). Revokes one token's delegations, or all of them when no token is given.",
    readOnly: false,
    schema: z.object({ token: z.string().optional().describe("Symbol or mint; omit to revoke every delegation") }),
    run: async ({ token }, ctx) => {
      const wallet = needWallet(ctx);
      const t = token ? await resolveToken(token) : null;
      const accts = (await tokenAccounts(wallet)).filter((a) => a.delegate && (!t || a.mint === t.id));
      if (!accts.length) throw new Error(`There's nothing to revoke${t ? ` for ${t.symbol}` : ""}: no delegations found.`);
      const steps = await pack(wallet, accts.map((a) => revokeGroup(wallet, a.pubkey, a.programId)), (i, n) => `Revoke delegations${n > 1 ? ` (${i + 1}/${n})` : ""}`);
      const name = t?.symbol ?? `${accts.length} token account${accts.length > 1 ? "s" : ""}`;
      const a = action({ kind: "revoke", steps, wallet, title: `Revoke delegation on ${name}`, summary: `Remove ${accts.length > 1 ? "every delegate's" : `${short(accts[0].delegate!, 6)}'s`} permission to move your ${t?.symbol ?? "tokens"}.${prompts(steps.length)}`, details: { Accounts: String(accts.length), Delegates: Array.from(new Set(accts.map((x) => short(x.delegate!, 6)))).join(", ") } });
      return { text: `Prepared: ${a.title}. ${notSent}`, action: a };
    },
  }),
  def({
    name: "prepare_close_empty",
    description: "Close the wallet's empty token accounts and reclaim the SOL rent locked in each (≈0.002 SOL apiece). Only accounts with a zero balance are touched.",
    readOnly: false,
    schema: z.object({}),
    run: async (_i, ctx) => {
      const wallet = needWallet(ctx);
      const empty = (await tokenAccounts(wallet)).filter((a) => a.raw === BigInt(0) && !a.isNative && a.state !== "frozen");
      if (!empty.length) throw new Error("No empty token accounts to close.");
      const steps = await pack(wallet, empty.map((a) => closeGroup(wallet, a.pubkey, a.programId)), (i, n) => `Close empty accounts${n > 1 ? ` (${i + 1}/${n})` : ""}`);
      const back = empty.length * TOKEN_ACCOUNT_RENT_SOL;
      const a = action({ kind: "close", steps, wallet, title: `Close ${empty.length} empty token account${empty.length > 1 ? "s" : ""}`, summary: `Reclaim about ${fmtNum(back)} SOL of rent.${prompts(steps.length)}`, details: { Accounts: String(empty.length), "SOL returned": `≈${fmtNum(back)} SOL`, Transactions: String(steps.length) } });
      return { text: `Prepared: ${a.title}. ${a.summary} ${notSent}`, action: a };
    },
  }),
  def({
    name: "network_info",
    description: `Network status for ${CHAIN_NAME}: current slot and epoch, live TPS, priority fees, estimated cost of a transfer and a swap in SOL and USD, and RPC latency.`,
    readOnly: true,
    schema: z.object({}),
    run: async () => {
      const t0 = Date.now();
      const slot = await rpc((c) => c.getSlot());
      const latency = Date.now() - t0;
      const [epoch, perf, fees, sol, version] = await Promise.all([
        rpc((c) => c.getEpochInfo()).catch(() => null),
        rpc((c) => c.getRecentPerformanceSamples(6) as Promise<{ numTransactions: number; numNonVoteTransactions?: number; samplePeriodSecs: number }[]>).catch(() => []),
        rpc((c) => c.getRecentPrioritizationFees()).catch(() => []),
        nativePrice(),
        rpc((c) => c.getVersion()).catch(() => null),
      ]);
      const secs = perf.reduce((s, p) => s + p.samplePeriodSecs, 0);
      const tps = secs ? perf.reduce((s, p) => s + p.numTransactions, 0) / secs : null;
      const nonVote = secs && perf.every((p) => p.numNonVoteTransactions != null) ? perf.reduce((s, p) => s + (p.numNonVoteTransactions ?? 0), 0) / secs : null;
      const vals = fees.map((f) => f.prioritizationFee).filter((v) => v > 0).sort((a, b) => a - b);
      const prio = vals.length ? vals[Math.floor(vals.length / 2)] : 0;
      const cost = (cu: number) => (5000 + (prio * cu) / 1e6) / LAMPORTS_PER_SOL;
      const transfer = cost(1_000), swap = cost(300_000);
      const usd = (n: number) => (sol ? ` (${fmtUsd(n * sol.usdPrice)})` : "");
      const usingPublic = SERVER_RPC_URLS[0] === PUBLIC_RPC;
      const data = {
        network: NETWORK, chain: CHAIN_ID, slot, epoch: epoch?.epoch ?? null, epochPct: epoch ? (epoch.slotIndex / epoch.slotsInEpoch) * 100 : null,
        tps, nonVoteTps: nonVote, priorityMicroLamports: prio, transferCost: transfer, swapCost: swap, solUsd: sol?.usdPrice ?? null,
        latencyMs: latency, rpc: usingPublic ? PUBLIC_RPC : "private RPC", version: version?.["solana-core"] ?? null, faucet: FAUCET_URL,
      };
      const text = [
        `${CHAIN_NAME} · slot ${fmtNum(slot, 0)}${epoch ? ` · epoch ${epoch.epoch} (${data.epochPct!.toFixed(0)}% done)` : ""} · RPC ${latency}ms`,
        tps ? `${fmtNum(tps, 0)} TPS${nonVote ? ` (${fmtNum(nonVote, 0)} non-vote)` : ""}` : "",
        `priority fee ≈ ${fmtNum(prio, 0)} µ-lamports/CU · base fee 5000 lamports per signature`,
        `≈ transfer ${transfer.toPrecision(2)} SOL${usd(transfer)} · swap ${swap.toPrecision(2)} SOL${usd(swap)}`,
        FAUCET_URL ? `devnet faucet: ${FAUCET_URL}` : "",
      ].filter(Boolean).join("\n");
      return { text, data };
    },
  }),
  def({
    name: "address_info",
    description: "Look up any Solana address: wallet, program, token mint, token account, or other program-owned account; SOL balance; and recent activity.",
    readOnly: true,
    schema: z.object({ address: z.string() }),
    run: async ({ address }) => {
      if (!isValidAddress(address)) throw new Error("Not a valid Solana address.");
      const pk = new PublicKey(address);
      const [info, sigs, sol] = await Promise.all([
        rpc((c) => c.getParsedAccountInfo(pk)),
        rpc((c) => c.getSignaturesForAddress(pk, { limit: 25 })).catch(() => []),
        nativePrice(),
      ]);
      const a = info.value;
      const onCurve = PublicKey.isOnCurve(pk.toBytes());
      const recent = `${sigs.length >= 25 ? "25+" : sigs.length} recent transactions${sigs[0]?.blockTime ? `, last ${new Date(sigs[0].blockTime * 1000).toISOString().slice(0, 10)}` : ""}`;
      if (!a) {
        return { text: `${address} has no account on-chain (0 SOL). ${onCurve ? "It's a valid wallet address that has never been funded, or was emptied." : "It's a program-derived address with nothing stored yet."} ${recent}.`, data: { address, kind: "empty", sol: 0, onCurve } };
      }
      const owner = a.owner.toBase58();
      const parsed = "parsed" in (a.data as object) ? (a.data as ParsedAccountData).parsed as { type?: string; info?: Record<string, unknown> } : null;
      const solBal = a.lamports / LAMPORTS_PER_SOL;
      let kind = "account", extra = "", token: unknown = null;
      if (a.executable) { kind = "program"; extra = programLabel(address) ? `Known program: ${programLabel(address)}.` : "An executable program."; }
      else if (owner === "11111111111111111111111111111111") { kind = onCurve ? "wallet" : "system account"; }
      else if (parsed?.type === "mint") { kind = "token mint"; const m = await tokenMeta(address); token = m && { symbol: m.symbol, name: m.name, decimals: m.decimals }; extra = m ? `Token ${m.symbol} (${m.name}), ${m.decimals} decimals, supply ${fmtNum(m.supply ?? 0)}. Mint authority ${m.mintAuthority ? "active" : "renounced"}, freeze authority ${m.freezeAuthority ? "active" : "renounced"}.` : ""; }
      else if (parsed?.type === "account") { kind = "token account"; const i = parsed.info as { mint: string; owner: string; tokenAmount: { uiAmountString: string } }; const m = await tokenMeta(i.mint).catch(() => null); extra = `Holds ${i.tokenAmount.uiAmountString} ${m?.symbol ?? short(i.mint)} for owner ${i.owner}. Send to the owner's wallet address, not this one.`; }
      else { extra = `Data account owned by ${programLabel(owner) ?? owner}.`; }
      const text = [`${address} is a ${kind}.`, `SOL ${fmtNum(solBal)}${sol ? ` (${fmtUsd(solBal * sol.usdPrice)})` : ""} · ${recent}`, extra].filter(Boolean).join("\n");
      return { text, data: { address, kind, owner, ownerLabel: programLabel(owner), sol: solBal, executable: a.executable, onCurve, token, recentCount: sigs.length } };
    },
  }),
  def({
    name: "explain_transaction",
    description: "Explain a Solana transaction by its signature in plain terms: status, what it did, SOL and token balance changes, programs used, and fee.",
    readOnly: true,
    schema: z.object({ signature: z.string() }),
    run: async ({ signature }) => {
      if (!isTxSig(signature)) throw new Error("That's not a transaction signature (a base58 string of about 88 characters).");
      const tx = await getTransaction(signature);
      if (!tx) return { text: "Transaction not found on this network (it may be too old for this RPC, or on another cluster).", isError: true };
      const sol = tx.solMoves.filter((m) => Math.abs(m.change) > 0.000001).slice(0, 8).map((m) => `${short(m.account)} ${m.change > 0 ? "+" : ""}${fmtNum(m.change, 6)} SOL`);
      const toks = tx.tokenMoves.slice(0, 10).map((m) => `${short(m.owner)} ${m.change > 0 ? "+" : ""}${fmtNum(m.change)} ${m.symbol}`);
      const text = [
        `${tx.err ? "FAILED" : "Succeeded"} · ${tx.summary} · slot ${fmtNum(tx.slot, 0)}${tx.timestamp ? ` · ${new Date(tx.timestamp).toISOString()}` : ""}`,
        `fee payer ${tx.feePayer} · fee ${fmtNum(tx.fee, 9)} SOL${tx.computeUnits ? ` · ${fmtNum(tx.computeUnits, 0)} compute units` : ""}`,
        `programs: ${tx.programs.map((p) => p.label ?? short(p.id)).join(", ")}`,
        sol.length ? `SOL changes: ${sol.join("; ")}` : "",
        toks.length ? `token changes: ${toks.join("; ")}` : "no token balance changes",
        tx.errText ? `error: ${tx.errText}` : "",
        EXPLORER(tx.hash),
      ].filter(Boolean).join("\n");
      return { text, data: tx };
    },
  }),
  def({
    name: "wallet_report",
    description: "Wallet Report Card: grade any Solana wallet's safety and hygiene from A+ to F (score out of 100). Checks open token delegations, SOL rent stuck in empty accounts, spam/dust tokens, and whether there is enough SOL for fees. Each failed check names the prepare_* tool that fixes it.",
    readOnly: true,
    schema: z.object({ address: z.string().optional().describe("Defaults to the connected wallet") }),
    run: async ({ address }, ctx) => {
      const a = address || needWallet(ctx);
      if (!isValidAddress(a)) throw new Error("That is not a valid Solana address.");
      const [p, accts] = await Promise.all([getPortfolio(a), tokenAccounts(a)]);
      const delegated = accts.filter((x) => x.delegate);
      const meta = await Promise.all(delegated.map((x) => tokenMeta(x.mint).catch(() => null)));
      const dels = delegated.map((x, i) => ({ delegate: x.delegate!, symbol: meta[i]?.symbol ?? short(x.mint), unlimited: x.delegatedRaw >= x.raw && x.raw > BigInt(0) }));
      const r = buildReport(p, dels);
      const lines = r.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.label}: ${c.detail}${c.fix ? ` (fix: ${c.fix.tool})` : ""}`);
      return { text: `Wallet ${short(a, 6)} grade: ${r.grade} (${r.score}/100). Net worth ${fmtUsd(r.netUsd)} across ${r.assets} assets.\n${lines.join("\n")}\nFull card: https://www.sundial-sol.com/utilities#report`, data: r };
    },
  }),
  def({
    name: "prepare_limit_order",
    description: `Limit order through Jupiter (Sundial's safe version of sniping): buy a token automatically when its price drops to a target, or sell when it rises to one (take profit). The user signs one transaction that locks the input in a Jupiter order; Jupiter's keepers fill it on-chain when the market reaches the price. Sundial never holds keys. Give either price_usd (target token price) or change_pct (relative to now, e.g. -20 = buy 20% below now, 50 = sell 50% above now). Minimum order $${LIMIT_MIN_USD}. Buys must be below the current price and sells above it; otherwise suggest a normal swap.`,
    readOnly: false,
    schema: z.object({
      side: z.enum(["buy", "sell"]),
      token: z.string().describe("The token to buy or sell (symbol or mint)"),
      amount: z.number().positive().describe("buy: how much of pay_with to spend; sell: how many tokens to sell"),
      pay_with: z.string().optional().describe("buy: token to spend, default SOL. sell: token to receive, default SOL"),
      price_usd: z.number().positive().optional(),
      change_pct: z.number().min(-99).max(10000).optional(),
      expires_hours: z.number().positive().max(24 * 90).optional().describe("Default: never expires (cancel any time)"),
    }),
    run: async ({ side, token, amount, pay_with, price_usd, change_pct, expires_hours }, ctx) => {
      const wallet = needWallet(ctx);
      const [t, q] = await Promise.all([resolveToken(token), resolveToken(pay_with || "SOL")]);
      if (t.id === q.id) throw new Error("Pick two different tokens.");
      const px = await getPrices([t.id, q.id]);
      const cur = px[t.id]?.usdPrice, qp = px[q.id]?.usdPrice;
      if (!cur || !qp) throw new Error(`No live USD price for ${!cur ? t.symbol : q.symbol}, so a price target can't be set.`);
      const target = price_usd ?? (change_pct != null ? cur * (1 + change_pct / 100) : null);
      if (!target) throw new Error("Give a target: a USD price (price_usd) or a % move from now (change_pct).");
      if (side === "buy" && target >= cur) throw new Error(`${t.symbol} is $${cur.toPrecision(4)} now, already at or below $${target.toPrecision(4)}. A normal swap buys it right away.`);
      if (side === "sell" && target <= cur) throw new Error(`${t.symbol} is $${cur.toPrecision(4)} now, already at or above $${target.toPrecision(4)}. A normal swap sells it right away. (Limit orders can't be stop-losses.)`);
      const input = side === "buy" ? q : t, output = side === "buy" ? t : q;
      const usd = amount * (side === "buy" ? qp : cur);
      if (usd < LIMIT_MIN_USD) throw new Error(`Jupiter limit orders must be at least $${LIMIT_MIN_USD}; this one is about $${usd.toFixed(2)}.`);
      const makingRaw = toRaw(amount, input.decimals);
      await requireBalance(input, wallet, makingRaw);
      const outAmount = side === "buy" ? (amount * qp) / target : (amount * target) / qp;
      const takingRaw = toRaw(outAmount, output.decimals);
      const expiresAt = expires_hours ? Date.now() + expires_hours * 3600_000 : undefined;
      const o = await createLimitOrder({ maker: wallet, inputMint: input.id, outputMint: output.id, makingRaw, takingRaw, expiresAt });
      const pct = ((target / cur - 1) * 100).toFixed(1);
      const a = action({
        kind: "limit", wallet, steps: [{ tx: o.transaction, label: `Place limit ${side}` }],
        title: side === "buy" ? `Limit buy ${t.symbol} at $${target.toPrecision(4)}` : `Limit sell ${t.symbol} at $${target.toPrecision(4)}`,
        summary: `${side === "buy" ? `Locks ${fmtNum(amount)} ${q.symbol} in a Jupiter order that buys ${t.symbol}` : `Locks ${fmtNum(amount)} ${t.symbol} in a Jupiter order that sells for ${q.symbol}`} automatically when ${t.symbol} reaches $${target.toPrecision(4)} (${pct}% from now). Cancel any time to get it back.`,
        details: { "Trigger price": `$${target.toPrecision(4)} per ${t.symbol}`, "Price now": `$${cur.toPrecision(4)} (${pct}%)`, "You lock": `${fmtNum(amount)} ${input.symbol}`, "You get": `≈ ${fmtNum(outAmount)} ${output.symbol}`, Expires: expiresAt ? new Date(expiresAt).toUTCString().replace(" GMT", " UTC") : "Never (cancel any time)", "Filled by": "Jupiter keepers, on-chain", Order: o.order },
      });
      return { text: `Prepared: ${a.title}. ${a.summary} ${notSent}`, action: a, data: { order: o.order, target, current: cur } };
    },
  }),
  def({
    name: "list_limit_orders",
    description: "List the connected wallet's (or any address's) open Jupiter limit orders: what's locked, the target, and the order id for cancelling.",
    readOnly: true,
    schema: z.object({ address: z.string().optional() }),
    run: async ({ address }, ctx) => {
      const a = address || needWallet(ctx);
      if (!isValidAddress(a)) throw new Error("That is not a valid Solana address.");
      const orders = await activeLimitOrders(a);
      if (!orders.length) return { text: `No open limit orders for ${short(a, 6)}.`, data: { orders } };
      const meta = await Promise.all(orders.flatMap((o) => [tokenMeta(o.inputMint).catch(() => null), tokenMeta(o.outputMint).catch(() => null)]));
      const lines = orders.map((o, i) => { const si = meta[i * 2]?.symbol ?? short(o.inputMint), so = meta[i * 2 + 1]?.symbol ?? short(o.outputMint); return `${fmtNum(o.remainingMakingAmount)} ${si} → ${fmtNum(o.takingAmount)} ${so} (rate ${fmtNum(o.takingAmount / (o.makingAmount || 1))} ${so}/${si})${o.expiredAt ? ` · expires ${o.expiredAt}` : ""} · order ${o.orderKey}`; });
      return { text: `${orders.length} open limit order${orders.length > 1 ? "s" : ""}:\n${lines.join("\n")}`, data: { orders } };
    },
  }),
  def({
    name: "prepare_cancel_limit_order",
    description: "Cancel one open Jupiter limit order (give its order id) or all of them, returning the locked tokens to the wallet.",
    readOnly: false,
    schema: z.object({ order: z.string().optional().describe("Order id from list_limit_orders; omit to cancel all") }),
    run: async ({ order }, ctx) => {
      const wallet = needWallet(ctx);
      if (order && !isValidAddress(order)) throw new Error("That order id doesn't look right. Run list_limit_orders to get it.");
      const txs = await cancelLimitOrders(wallet, order).catch((e: Error) => { throw new Error(/no orders/i.test(e.message) ? "There are no open limit orders to cancel." : e.message); });
      if (!txs.length) throw new Error("There are no open limit orders to cancel.");
      const a = action({ kind: "cancel", wallet, steps: txs.map((tx, i) => ({ tx, label: `Cancel limit order${txs.length > 1 ? ` (${i + 1}/${txs.length})` : ""}` })), title: order ? "Cancel limit order" : "Cancel all limit orders", summary: `Close ${order ? "the order" : "every open order"} and return the locked tokens to your wallet.${prompts(txs.length)}`, details: order ? { Order: order } : { Transactions: String(txs.length) } });
      return { text: `Prepared: ${a.title}. ${notSent}`, action: a };
    },
  }),
  def({
    name: "sol_price_history",
    description: "Daily SOL/USD price history for the past N days (for charts or 'how has SOL done this month').",
    readOnly: true,
    schema: z.object({ days: z.number().int().min(1).max(365).optional() }),
    run: async ({ days }) => {
      const d = days ?? 30;
      const points = await nativeHistory(d);
      const first = points[0]?.p, last = points.at(-1)?.p;
      return { text: `SOL ${d}d: ${fmtUsd(first)} → ${fmtUsd(last)} (${first && last ? ((last / first - 1) * 100).toFixed(1) : "?"}%). ${points.length} daily points.`, data: { points } };
    },
  }),
];

function fmtPctOpt(n?: number | null) { return n == null ? "—" : (n >= 0 ? "+" : "") + n.toFixed(2) + "%"; }

export const TOOL_MAP = Object.fromEntries(TOOLS.map((t) => [t.name, t]));
export const TOOL_NAMES = TOOLS.map((t) => t.name);

export async function runTool(name: string, input: unknown, ctx: ToolContext): Promise<ToolResult> {
  const tool = TOOL_MAP[name];
  if (!tool) return { text: `Unknown tool ${name}`, isError: true };
  const parsed = tool.schema.safeParse(input ?? {});
  if (!parsed.success) return { text: `Invalid input for ${name}: ${parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`, isError: true };
  try {
    return await tool.run(parsed.data, ctx);
  } catch (e) {
    return { text: `${name} failed: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`, isError: true };
  }
}

/** JSON schema for Claude / MCP. */
export function toolJsonSchemas(names?: string[]) {
  return TOOLS.filter((t) => !names || names.includes(t.name)).map((t) => ({ name: t.name, description: t.description, input_schema: z.toJSONSchema(t.schema) as Record<string, unknown> }));
}

