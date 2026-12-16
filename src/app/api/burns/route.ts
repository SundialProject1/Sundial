import { getBurnLedger } from "@/lib/burns";

export async function GET() {
  try {
    return Response.json(await getBurnLedger(), { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch (e) {
    console.error("[burns]", e instanceof Error ? e.stack : e);
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
