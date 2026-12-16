/** Sign-in with a Solana wallet: the wallet signs a plain message, the server returns an HMAC session token. */
import { createHmac, timingSafeEqual } from "crypto";
import { ed25519 } from "@noble/curves/ed25519";
import bs58 from "bs58";
import { isValidAddress } from "./chain";

const SESSION_DAYS = 30;
const MESSAGE_MAX_AGE_MS = 10 * 60_000;

function secret() {
  const s = process.env.API_KEY_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("API_KEY_SECRET is not set.");
  return s || "sundial-local-dev-only";
}

/** The exact text the wallet signs. The client builds the same string. */
export function signInMessage(wallet: string, issuedAt: string) {
  return `Sign in to Sundial\n\nWallet: ${wallet}\nIssued: ${issuedAt}\n\nThis only proves you own this wallet. It is free and cannot move any funds.`;
}

export function verifySignIn(wallet: string, issuedAt: string, signatureB58: string): boolean {
  if (!isValidAddress(wallet)) return false;
  const t = Date.parse(issuedAt);
  if (!Number.isFinite(t) || Math.abs(Date.now() - t) > MESSAGE_MAX_AGE_MS) return false;
  try {
    return ed25519.verify(bs58.decode(signatureB58), new TextEncoder().encode(signInMessage(wallet, issuedAt)), bs58.decode(wallet));
  } catch { return false; }
}

const mac = (body: string) => createHmac("sha256", secret()).update(`session:${body}`).digest("base64url");

export function issueSession(wallet: string) {
  const exp = Date.now() + SESSION_DAYS * 86400_000;
  const body = `${wallet}.${exp}`;
  return { token: `${body}.${mac(body)}`, exp };
}

/** Returns the wallet a request is signed in as, or null. Reads `Authorization: Bearer <token>`. */
export function sessionWallet(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  const [wallet, exp, sig] = token.split(".");
  if (!wallet || !exp || !sig || !isValidAddress(wallet) || Number(exp) < Date.now()) return null;
  const a = Buffer.from(sig), b = Buffer.from(mac(`${wallet}.${exp}`));
  return a.length === b.length && timingSafeEqual(a, b) ? wallet : null;
}

export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}
