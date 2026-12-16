import { createHmac, randomBytes, timingSafeEqual } from "crypto";

function secret() {
  const s = process.env.API_KEY_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("API_KEY_SECRET is not set.");
  return s || "sundial-local-dev-only";
}
/** Stateless keys: sdl_<id>.<hmac>. The server verifies the signature; no database needed. */
export function mintKey(name: string) {
  const id = randomBytes(12).toString("hex");
  const sig = createHmac("sha256", secret()).update(`${id}:${name}`).digest("hex").slice(0, 32);
  const nameB64 = Buffer.from(name).toString("base64url");
  return { id, key: `sdl_${id}.${nameB64}.${sig}`, prefix: `sdl_${id.slice(0, 6)}` };
}
export function verifyKey(key: string | null): { ok: boolean; id?: string; name?: string } {
  if (!key || !key.startsWith("sdl_")) return { ok: false };
  const [idPart, nameB64, sig] = key.slice(4).split(".");
  if (!idPart || !nameB64 || !sig) return { ok: false };
  const name = Buffer.from(nameB64, "base64url").toString();
  const expect = createHmac("sha256", secret()).update(`${idPart}:${name}`).digest("hex").slice(0, 32);
  const a = Buffer.from(sig), b = Buffer.from(expect);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false };
  return { ok: true, id: idPart, name };
}
