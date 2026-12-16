/** Tiny Upstash Redis REST client (works on Vercel without a driver). Configured by the Vercel ↔ Upstash integration. */
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

export const kvReady = !!(URL_ && TOKEN);

export async function kv<T = unknown>(...cmd: (string | number)[]): Promise<T> {
  if (!kvReady) throw new Error("Database isn't configured.");
  const r = await fetch(URL_, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(cmd), cache: "no-store" });
  const j = (await r.json().catch(() => null)) as { result?: T; error?: string } | null;
  if (!r.ok || !j || j.error) throw new Error(j?.error || `Database error (HTTP ${r.status})`);
  return j.result as T;
}

export async function kvPipe(cmds: (string | number)[][]): Promise<unknown[]> {
  if (!kvReady) throw new Error("Database isn't configured.");
  const r = await fetch(`${URL_}/pipeline`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(cmds), cache: "no-store" });
  const j = (await r.json().catch(() => null)) as { result?: unknown; error?: string }[] | null;
  if (!r.ok || !j) throw new Error(`Database error (HTTP ${r.status})`);
  return j.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}
