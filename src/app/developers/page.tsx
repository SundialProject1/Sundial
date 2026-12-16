"use client";
import { useEffect, useState } from "react";
import { Copy, KeyRound, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { TOOL_LABELS, TOOL_NAMES } from "@/lib/tool-names";
import { fmtDate } from "@/lib/format";
import { PageHead, Spinner, useMounted } from "@/components/ui";
import { CHAIN_NAME } from "@/lib/constants";

export default function Developers() {
  const mounted = useMounted();
  const keys = useStore((s) => s.apiKeys);
  const add = useStore((s) => s.addApiKey);
  const remove = useStore((s) => s.removeApiKey);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("https://your-sundial.app");
  useEffect(() => setOrigin(window.location.origin), []);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const r = await fetch("/api/keys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) return;
    add({ id: j.id, name: j.name, prefix: j.prefix, createdAt: j.createdAt });
    setFresh(j.key); setName("");
  }

  const curl = `curl -X POST ${origin}/api/mcp \\
  -H "X-API-Key: YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_prices","arguments":{"tokens":["SOL","JUP"]}}}'`;
  const desktop = `{
  "mcpServers": {
    "sundial": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${origin}/api/mcp", "--header", "X-API-Key:YOUR_API_KEY"]
    }
  }
}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <PageHead kicker="Build on Sundial" title="Developers" sub="Use Sundial's tools from your own code or from any MCP client, like Claude Desktop or Cursor." />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card p-6">
          <div className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sun-soft text-clay"><KeyRound size={16} /></span><span className="display text-lg">API keys</span></div>
          <div className="mt-4 flex gap-2"><input className="input" placeholder="Key name, e.g. “trading bot”" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn btn-clay" onClick={create} disabled={busy || !name.trim()}>{busy ? <Spinner /> : "Create"}</button></div>
          {fresh && (
            <div className="mt-4 rounded-xl border border-clay/30 bg-sun-soft p-3">
              <div className="text-sm font-bold">Copy this key now. It won&apos;t be shown again.</div>
              <div className="mono mt-2 break-all text-xs">{fresh}</div>
              <button className="btn btn-sm mt-2" onClick={() => navigator.clipboard.writeText(fresh)}><Copy size={14} /> Copy</button>
            </div>
          )}
          <div className="mt-4">
            {mounted && keys.length === 0 && <p className="text-sm text-ink-3">No keys yet.</p>}
            {mounted && keys.map((k) => (
              <div key={k.id} className="flex items-center justify-between border-t border-line-soft py-2.5 text-sm">
                <span><span className="block font-semibold">{k.name}</span><span className="mono text-xs text-ink-3">{k.prefix}… · {fmtDate(k.createdAt)}</span></span>
                <button onClick={() => remove(k.id)} aria-label="Forget key"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-3">Keys are signed by the server. Forgetting a key here removes it from this list. To revoke every key, rotate the server&apos;s API_KEY_SECRET.</p>
        </div>
        <div className="card p-6">
          <div className="display text-lg">MCP endpoint</div>
          <div className="mono mt-2 rounded-xl bg-paper-2 p-3 text-sm">POST {origin}/api/mcp</div>
          <p className="mt-2 text-sm text-ink-2">Send your key in the <code className="mono">X-API-Key</code> header. Supports <code className="mono">initialize</code>, <code className="mono">tools/list</code>, and <code className="mono">tools/call</code>. Transaction tools take a <code className="mono">wallet</code> argument (base58 address) and return unsigned {CHAIN_NAME} transactions (base64 <code className="mono">VersionedTransaction</code>, fee payer = wallet) to sign and send in order. Refresh the blockhash before signing.</p>
          <div className="mt-4 text-sm font-bold">Example request</div>
          <pre className="mono mt-1 overflow-x-auto rounded-xl bg-ink p-3 text-xs text-[#f3dfae]">{curl}</pre>
          <div className="mt-4 text-sm font-bold">Claude Desktop config</div>
          <pre className="mono mt-1 overflow-x-auto rounded-xl bg-ink p-3 text-xs text-[#f3dfae]">{desktop}</pre>
        </div>
      </div>
      <div className="card mt-5 p-6">
        <div className="display text-lg">Available tools ({TOOL_NAMES.length})</div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {TOOL_NAMES.map((t) => <div key={t} className="card-soft p-3"><div className="mono text-sm font-semibold">{t} {TOOL_LABELS[t].writes && <span className="tag ml-1 !py-0 !text-[10px]">tx</span>}</div><div className="text-xs text-ink-3">{TOOL_LABELS[t].blurb}</div></div>)}
        </div>
      </div>
    </div>
  );
}
