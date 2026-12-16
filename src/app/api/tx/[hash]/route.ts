import { getTransaction, isTxSig } from "@/lib/chain";

export async function GET(_req: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  if (!isTxSig(hash)) return Response.json({ error: "Not a valid transaction signature" }, { status: 400 });
  try {
    const tx = await getTransaction(hash);
    if (!tx) return Response.json({ error: "Transaction not found on this network" }, { status: 404 });
    return Response.json(tx);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message.split("\n")[0] : String(e) }, { status: 502 });
  }
}
