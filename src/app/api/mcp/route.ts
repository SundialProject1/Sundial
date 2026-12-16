/**
 * Minimal MCP (Model Context Protocol) server over streamable HTTP (JSON responses).
 * Auth: X-API-Key header with a key minted on /developers.
 */
import { verifyKey } from "@/lib/apikeys";
import { runTool, toolJsonSchemas } from "@/lib/tools";
import { isValidAddress } from "@/lib/chain";

type RpcReq = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

function rpc(id: RpcReq["id"], result: unknown) { return { jsonrpc: "2.0", id: id ?? null, result }; }
function rpcErr(id: RpcReq["id"], code: number, message: string) { return { jsonrpc: "2.0", id: id ?? null, error: { code, message } }; }

async function handle(m: RpcReq) {
  switch (m.method) {
    case "initialize":
      return rpc(m.id, { protocolVersion: (m.params?.protocolVersion as string) ?? "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "sundial-solana", version: "2.0.0" } });
    case "notifications/initialized":
      return null;
    case "ping":
      return rpc(m.id, {});
    case "tools/list":
      return rpc(m.id, { tools: toolJsonSchemas().map((t) => ({ name: t.name, description: t.description + (t.name.startsWith("prepare_") ? " Requires a `wallet` argument (base58 address); returns unsigned Solana transactions (base64 VersionedTransaction, fee payer = wallet) to sign and send in order. Refresh the blockhash before signing." : ""), inputSchema: t.name.startsWith("prepare_") || ["get_portfolio", "recent_activity", "check_delegations"].includes(t.name) ? { ...t.input_schema, properties: { ...(t.input_schema.properties as object), wallet: { type: "string", description: "Wallet address to act for" } } } : t.input_schema })) });
    case "tools/call": {
      const name = String(m.params?.name ?? "");
      const args = { ...((m.params?.arguments as Record<string, unknown>) ?? {}) };
      const wallet = typeof args.wallet === "string" && isValidAddress(args.wallet) ? args.wallet : null;
      delete args.wallet;
      const r = await runTool(name, args, { wallet });
      const content: { type: "text"; text: string }[] = [{ type: "text", text: r.text }];
      if (r.action) content.push({ type: "text", text: JSON.stringify({ chain: r.action.chainId, wallet: r.action.wallet, steps: r.action.steps, title: r.action.title, details: r.action.details }) });
      return rpc(m.id, { content, isError: !!r.isError });
    }
    default:
      return rpcErr(m.id, -32601, `Method not found: ${m.method}`);
  }
}

export async function POST(req: Request) {
  const auth = verifyKey(req.headers.get("x-api-key") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null);
  if (!auth.ok) return Response.json(rpcErr(null, -32001, "Missing or invalid X-API-Key"), { status: 401 });
  let payload: RpcReq | RpcReq[];
  try { payload = await req.json(); } catch { return Response.json(rpcErr(null, -32700, "Parse error"), { status: 400 }); }
  if (Array.isArray(payload)) {
    const out = (await Promise.all(payload.map(handle))).filter(Boolean);
    return out.length ? Response.json(out) : new Response(null, { status: 202 });
  }
  const out = await handle(payload);
  return out ? Response.json(out) : new Response(null, { status: 202 });
}

export async function GET() {
  return Response.json({ name: "sundial", transport: "streamable-http (JSON)", auth: "X-API-Key", methods: ["initialize", "tools/list", "tools/call"] });
}
