import { getPrices } from "@/lib/market";

export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 40);
  return Response.json(await getPrices(ids));
}
