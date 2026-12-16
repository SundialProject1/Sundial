/** Wallet sign-in: verify a signed message and return a session token. */
import { verifySignIn, issueSession } from "@/lib/session";

export async function POST(req: Request) {
  const { wallet, issuedAt, signature } = (await req.json().catch(() => ({}))) as { wallet?: string; issuedAt?: string; signature?: string };
  if (!wallet || !issuedAt || !signature || !verifySignIn(wallet, issuedAt, signature))
    return Response.json({ error: "Couldn't verify that signature. Try signing in again." }, { status: 401 });
  try { return Response.json({ wallet, ...issueSession(wallet) }); }
  catch (e) { return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}
