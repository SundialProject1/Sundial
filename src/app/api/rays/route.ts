/** Rays status (GET) and top-up crediting after an on-chain payment (POST). */
import { sessionWallet, clientIp } from "@/lib/session";
import { raysEnforced, balanceUnits, grantWelcome, history, guestUsedToday, claimTopup, UNITS_PER_RAY, GUEST_FREE_DAILY } from "@/lib/rays";

const err = (e: unknown, status = 400) => Response.json({ error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET(req: Request) {
  if (!raysEnforced()) return Response.json({ enforced: false });
  const wallet = sessionWallet(req), ip = clientIp(req);
  try {
    if (!wallet) return Response.json({ enforced: true, signedIn: false, guestFreeDaily: GUEST_FREE_DAILY, guestUsedToday: await guestUsedToday(ip) });
    const welcomed = await grantWelcome(wallet, ip).catch(() => false);
    const [units, h] = await Promise.all([balanceUnits(wallet), history(wallet)]);
    return Response.json({ enforced: true, signedIn: true, wallet, balance: units / UNITS_PER_RAY, welcomed, ...h }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return err(e, 503); }
}

export async function POST(req: Request) {
  if (!raysEnforced()) return err("Top-ups aren't switched on yet.");
  const wallet = sessionWallet(req);
  if (!wallet) return err("Sign in with your wallet first.", 401);
  const { quoteId, signature } = (await req.json().catch(() => ({}))) as { quoteId?: string; signature?: string };
  if (!quoteId || !signature) return err("Missing payment details.");
  try {
    const r = await claimTopup(wallet, quoteId, signature);
    return Response.json({ ok: true, ...r, balance: (await balanceUnits(wallet)) / UNITS_PER_RAY });
  } catch (e) { return err(e); }
}
