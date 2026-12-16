/** Builds an unsigned Ray top-up payment (SOL or USDC) to the treasury. */
import { TREASURY, USDC_MINT, NATIVE, RAY_MIN_TOPUP, RAY_USD } from "@/lib/constants";
import { isValidAddress, tokenAccounts } from "@/lib/chain";
import { getPrices } from "@/lib/market";
import { pack, solTransferGroup, splTransferGroup } from "@/lib/txbuild";
import { toRaw } from "@/lib/tools";
import { randomBytes } from "crypto";
import { raysEnforced, saveQuote } from "@/lib/rays";
import { sessionWallet } from "@/lib/session";

export async function POST(req: Request) {
  const { wallet, rays, payWith } = (await req.json().catch(() => ({}))) as { wallet?: string; rays?: number; payWith?: "SOL" | "USDC" };
  if (!TREASURY || !raysEnforced()) return Response.json({ error: "Top-ups aren't switched on for this deployment yet." }, { status: 400 });
  if (sessionWallet(req) !== wallet) return Response.json({ error: "Sign in with this wallet first." }, { status: 401 });
  const quoteId = randomBytes(12).toString("hex");
  if (!wallet || !isValidAddress(wallet)) return Response.json({ error: "Connect a wallet first." }, { status: 400 });
  if (!rays || !(rays >= RAY_MIN_TOPUP) || rays > 10_000) return Response.json({ error: `Top up between ${RAY_MIN_TOPUP} and 10,000 Rays.` }, { status: 400 });
  const usd = rays * RAY_USD;
  try {
    if (payWith === "USDC") {
      const src = (await tokenAccounts(wallet)).filter((a) => a.mint === USDC_MINT).sort((a, b) => (b.raw > a.raw ? 1 : -1))[0];
      const raw = toRaw(usd, 6);
      if (!src || src.raw < raw) return Response.json({ error: `Not enough USDC: this needs ${usd} USDC.` }, { status: 400 });
      const [step] = await pack(wallet, [splTransferGroup({ owner: wallet, source: src.pubkey, mint: USDC_MINT, to: TREASURY, raw, decimals: 6, programId: src.programId })], () => "Buy Rays");
      await saveQuote(quoteId, { wallet, rays, payWith: "USDC", raw: raw.toString() });
      return Response.json({ step, paid: `${usd} USDC`, quoteId });
    }
    const price = (await getPrices([NATIVE]))[NATIVE]?.usdPrice;
    if (!price) return Response.json({ error: "Couldn't fetch the SOL price." }, { status: 502 });
    const sol = (usd / price) * 1.002; // tiny buffer for price movement
    const lamports = toRaw(sol, 9);
    const [step] = await pack(wallet, [solTransferGroup(wallet, TREASURY, lamports)], () => "Buy Rays");
    await saveQuote(quoteId, { wallet, rays, payWith: "SOL", raw: lamports.toString() });
    return Response.json({ step, paid: `${sol.toFixed(4)} SOL`, quoteId });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
