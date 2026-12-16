import { getPortfolio, isValidAddress } from "@/lib/chain";

export async function GET(_req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isValidAddress(address)) return Response.json({ error: "Invalid address" }, { status: 400 });
  try {
    return Response.json(await getPortfolio(address));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
