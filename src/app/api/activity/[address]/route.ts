import { getRecentTransactions, isValidAddress } from "@/lib/chain";

export async function GET(req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isValidAddress(address)) return Response.json({ error: "Invalid address" }, { status: 400 });
  const limit = Math.min(50, Number(new URL(req.url).searchParams.get("limit") ?? 25));
  try {
    return Response.json({ txs: await getRecentTransactions(address, limit) });
  } catch (e) {
    return Response.json({ txs: [], unavailable: true, error: e instanceof Error ? e.message : String(e) });
  }
}
