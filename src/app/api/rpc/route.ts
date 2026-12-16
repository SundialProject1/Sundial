/**
 * Narrow JSON-RPC proxy for the browser: lets the wallet layer fetch blockhashes, broadcast and
 * confirm transactions without exposing a keyed RPC URL or hitting public-RPC CORS limits.
 */
import { SERVER_RPC_URLS } from "@/lib/constants";

const ALLOWED = new Set(["getLatestBlockhash", "getSignatureStatuses", "getBlockHeight", "sendTransaction", "getBalance", "getSlot", "simulateTransaction"]);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { id?: unknown; method?: string; params?: unknown[] } | null;
  if (!body?.method || !ALLOWED.has(body.method)) return Response.json({ jsonrpc: "2.0", id: body?.id ?? null, error: { code: -32601, message: "Method not allowed" } }, { status: 400 });
  const payload = JSON.stringify({ jsonrpc: "2.0", id: body.id ?? 1, method: body.method, params: body.params ?? [] });
  let last = "No RPC endpoint answered.";
  for (const url of SERVER_RPC_URLS) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: payload, cache: "no-store" });
      if (r.status === 429 || r.status >= 500) { last = `RPC ${r.status}`; continue; }
      return new Response(await r.text(), { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    } catch (e) { last = e instanceof Error ? e.message : String(e); }
  }
  return Response.json({ jsonrpc: "2.0", id: body.id ?? null, error: { code: -32000, message: last } }, { status: 502 });
}
