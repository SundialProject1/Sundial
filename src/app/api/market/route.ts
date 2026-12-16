import { topTokens, searchTokens, tokenById, type TopSort } from "@/lib/market";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const list = sp.get("list") ?? "top";
  try {
    switch (list) {
      case "top": return Response.json(await topTokens((sp.get("sort") ?? "holders") as TopSort, 50));
      case "search": return Response.json(await searchTokens(sp.get("q") ?? ""));
      case "token": {
        const t = await tokenById(sp.get("id") ?? "");
        return t ? Response.json(t) : Response.json({ error: "Not found" }, { status: 404 });
      }
      default: return Response.json({ error: "Unknown list" }, { status: 400 });
    }
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
