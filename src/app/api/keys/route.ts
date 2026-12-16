import { mintKey } from "@/lib/apikeys";

export async function POST(req: Request) {
  const { name } = (await req.json().catch(() => ({}))) as { name?: string };
  const clean = (name ?? "").trim().slice(0, 40);
  if (!clean) return Response.json({ error: "Name required" }, { status: 400 });
  const k = mintKey(clean);
  return Response.json({ ...k, name: clean, createdAt: Date.now() });
}
