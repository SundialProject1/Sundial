import { runTool, TOOL_NAMES } from "@/lib/tools";
import { isValidAddress } from "@/lib/chain";

export async function POST(req: Request) {
  const { name, input, wallet } = (await req.json().catch(() => ({}))) as { name?: string; input?: unknown; wallet?: string };
  if (!name || !(TOOL_NAMES as string[]).includes(name)) return Response.json({ error: "Unknown tool" }, { status: 400 });
  const r = await runTool(name, input ?? {}, { wallet: wallet && isValidAddress(wallet) ? wallet : null });
  return Response.json(r, { status: r.isError ? 422 : 200 });
}
