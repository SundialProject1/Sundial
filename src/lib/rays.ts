/** Server-side Rays ledger (Upstash Redis). Balances are stored in hundredths of a Ray: 1 message = 1 unit. */
import { kv, kvPipe, kvReady } from "./kv";
import { rpc } from "./chain";
import { PublicKey } from "@solana/web3.js";
import { TREASURY, RAY_PER_MESSAGE, RAY_WELCOME_GRANT, USDC_MINT, LAMPORTS_PER_SOL } from "./constants";

export const UNITS_PER_RAY = 100;
export const MSG_UNITS = Math.round(RAY_PER_MESSAGE * UNITS_PER_RAY);
export const GUEST_FREE_DAILY = 10;          // messages a day without signing in, per IP
const WELCOME_MIN_SOL = 0.02;                // a wallet must hold this much SOL to get the welcome gift
const WELCOMES_PER_IP_DAILY = 3;

/** Rays are charged only when payments go somewhere and there is a ledger to keep them in. */
export const raysEnforced = () => !!TREASURY && kvReady;

const day = () => new Date().toISOString().slice(0, 10);
const K = {
  bal: (w: string) => `rays:bal:${w}`,
  welcome: (w: string) => `rays:welcome:${w}`,
  usage: (w: string) => `rays:use:${w}`,
  buys: (w: string) => `rays:buys:${w}`,
  quote: (id: string) => `rays:quote:${id}`,
  sig: (s: string) => `rays:sig:${s}`,
  guest: (ip: string) => `rays:guest:${ip}:${day()}`,
  welcomeIp: (ip: string) => `rays:welcomeip:${ip}:${day()}`,
};

export type RayEvent = { ts: number; rays: number; note: string; hash?: string; paid?: string };

export async function balanceUnits(wallet: string) { return Number((await kv<string | null>("GET", K.bal(wallet))) ?? 0); }

/** One-time welcome gift for a wallet that holds a little SOL (stops farming with empty wallets). */
export async function grantWelcome(wallet: string, ip: string): Promise<boolean> {
  if (RAY_WELCOME_GRANT <= 0) return false;
  const first = await kv<string | null>("SET", K.welcome(wallet), "1", "NX");
  if (first !== "OK") return false;
  try {
    const lamports = await rpc((c) => c.getBalance(new PublicKey(wallet)));
    const perIp = Number(await kv("INCR", K.welcomeIp(ip))); await kv("EXPIRE", K.welcomeIp(ip), 172800);
    if (lamports < WELCOME_MIN_SOL * LAMPORTS_PER_SOL || perIp > WELCOMES_PER_IP_DAILY) { await kv("DEL", K.welcome(wallet)); return false; }
    const ev: RayEvent = { ts: Date.now(), rays: RAY_WELCOME_GRANT, note: "Welcome gift" };
    await kvPipe([["INCRBY", K.bal(wallet), RAY_WELCOME_GRANT * UNITS_PER_RAY], ["LPUSH", K.buys(wallet), JSON.stringify(ev)]]);
    return true;
  } catch (e) { await kv("DEL", K.welcome(wallet)).catch(() => {}); throw e; }
}

const SPEND = "local b=tonumber(redis.call('GET',KEYS[1]) or '0'); local c=tonumber(ARGV[1]); if b>=c then return redis.call('DECRBY',KEYS[1],c) else return -1 end";

/** Charge one message. Returns the remaining balance in units, or null when out of Rays. */
export async function chargeMessage(who: { wallet: string | null; ip: string }, note: string): Promise<{ ok: boolean; left: number | null; guest: boolean }> {
  if (!who.wallet) {
    const n = Number(await kv("INCR", K.guest(who.ip))); if (n === 1) await kv("EXPIRE", K.guest(who.ip), 172800);
    return { ok: n <= GUEST_FREE_DAILY, left: Math.max(0, GUEST_FREE_DAILY - n), guest: true };
  }
  const left = Number(await kv("EVAL", SPEND, 1, K.bal(who.wallet), MSG_UNITS));
  if (left < 0) return { ok: false, left: 0, guest: false };
  await kvPipe([["LPUSH", K.usage(who.wallet), JSON.stringify({ ts: Date.now(), rays: -RAY_PER_MESSAGE, note })], ["LTRIM", K.usage(who.wallet), 0, 499]]);
  return { ok: true, left, guest: false };
}

export async function guestUsedToday(ip: string) { return Number((await kv<string | null>("GET", K.guest(ip))) ?? 0); }

export async function history(wallet: string) {
  const [use, buys] = (await kvPipe([["LRANGE", K.usage(wallet), 0, 499], ["LRANGE", K.buys(wallet), 0, 99]])) as string[][];
  const parse = (a: string[]) => a.map((s) => { try { return JSON.parse(s) as RayEvent; } catch { return null; } }).filter(Boolean) as RayEvent[];
  return { usage: parse(use), purchases: parse(buys) };
}

// ───────── top-ups ─────────
export type Quote = { wallet: string; rays: number; payWith: "SOL" | "USDC"; raw: string };

export async function saveQuote(id: string, q: Quote) { await kv("SET", K.quote(id), JSON.stringify(q), "EX", 3600); }

/** Credit a top-up after checking on-chain that the wallet really paid the treasury at least the quoted amount. */
export async function claimTopup(wallet: string, quoteId: string, signature: string): Promise<{ rays: number }> {
  const qs = await kv<string | null>("GET", K.quote(quoteId));
  if (!qs) throw new Error("This top-up quote expired. Start the top-up again.");
  const q = JSON.parse(qs) as Quote;
  if (q.wallet !== wallet) throw new Error("This top-up belongs to a different wallet.");
  if ((await kv<string | null>("SET", K.sig(signature), wallet, "NX")) !== "OK") throw new Error("This payment was already counted.");
  try {
    let tx = null;
    for (let i = 0; i < 8 && !tx; i++) {
      tx = await rpc((c) => c.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }));
      if (!tx) await new Promise((r) => setTimeout(r, 1500));
    }
    if (!tx || !tx.meta) throw new Error("Couldn't find that payment on-chain yet. Try again in a minute.");
    if (tx.meta.err) throw new Error("That payment failed on-chain.");
    const keys = tx.transaction.message.accountKeys;
    if (!keys.some((k) => k.signer && k.pubkey.toBase58() === wallet)) throw new Error("That payment wasn't signed by your wallet.");
    let received = BigInt(0);
    if (q.payWith === "SOL") {
      const i = keys.findIndex((k) => k.pubkey.toBase58() === TREASURY);
      if (i >= 0) received = BigInt(tx.meta.postBalances[i] - tx.meta.preBalances[i]);
    } else {
      const bal = (arr: typeof tx.meta.postTokenBalances) => (arr ?? []).filter((b) => b.owner === TREASURY && b.mint === USDC_MINT).reduce((s, b) => s + BigInt(b.uiTokenAmount.amount), BigInt(0));
      received = bal(tx.meta.postTokenBalances) - bal(tx.meta.preTokenBalances);
    }
    if (received < BigInt(q.raw)) throw new Error("That payment is smaller than the quote.");
    const paid = q.payWith === "SOL" ? `${(Number(q.raw) / LAMPORTS_PER_SOL).toFixed(4)} SOL` : `${Number(q.raw) / 1e6} USDC`;
    const ev: RayEvent = { ts: Date.now(), rays: q.rays, note: "Top-up", hash: signature, paid };
    await kvPipe([["INCRBY", K.bal(wallet), q.rays * UNITS_PER_RAY], ["LPUSH", K.buys(wallet), JSON.stringify(ev)], ["DEL", K.quote(quoteId)]]);
    return { rays: q.rays };
  } catch (e) {
    await kv("DEL", K.sig(signature)).catch(() => {});
    throw e;
  }
}
