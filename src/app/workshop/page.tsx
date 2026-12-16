"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Save, Trash2, MessagesSquare, Search } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAgents, AgentBadge, HUE_BG } from "@/lib/useAgents";
import { WORKSHOP_TEMPLATES, type AgentConfig } from "@/lib/agents";
import { TOOL_LABELS, TOOL_NAMES } from "@/lib/tool-names";
import { PageHead, useMounted } from "@/components/ui";

const GLYPHS = ["◆", "✶", "☾", "⚑", "♜", "❖", "⌘", "✺", "◎", "▲", "⚘", "♞"];
const blank = (): AgentConfig => ({ id: "", name: "", role: "", blurb: "", glyph: "◆", hue: "sky", tools: ["get_prices", "search_tokens", "token_report"], handoffs: [], instructions: "", starters: [], builtIn: false });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);

function Workshop() {
  const params = useSearchParams();
  const router = useRouter();
  const mounted = useMounted();
  const { all, byId, custom } = useAgents();
  const save = useStore((s) => s.saveAgent);
  const remove = useStore((s) => s.deleteAgent);
  const [a, setA] = useState<AgentConfig>(blank());
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!mounted) return;
    const edit = params.get("edit"); const from = params.get("from");
    if (edit && byId[edit] && !byId[edit].builtIn) { setA(byId[edit]); setEditing(edit); }
    else if (from && byId[from]) { const src = byId[from]; setA({ ...src, id: "", name: src.name + " (remix)", builtIn: false }); setEditing(null); }
  }, [mounted, params, byId]);

  function commit() {
    setErr(null);
    if (!a.name.trim()) return setErr("Give your agent a name.");
    if (!a.instructions.trim()) return setErr("Write a few lines of instructions.");
    if (!a.tools.length) return setErr("Pick at least one tool.");
    const id = editing ?? (slug(a.name) || "agent");
    if (!editing && byId[id]) return setErr(`@${id} is taken. Try another name.`);
    save({ ...a, id, builtIn: false, role: a.role || "Custom agent", blurb: a.blurb || a.instructions.slice(0, 120), starters: a.starters.filter(Boolean) });
    setEditing(id); setSaved(true); setTimeout(() => setSaved(false), 1500);
    router.replace(`/workshop?edit=${id}`);
  }

  const toggleTool = (t: string) => setA((x) => ({ ...x, tools: x.tools.includes(t) ? x.tools.filter((y) => y !== t) : [...x.tools, t] }));
  const toggleHand = (t: string) => setA((x) => ({ ...x, handoffs: x.handoffs.includes(t) ? x.handoffs.filter((y) => y !== t) : [...x.handoffs, t] }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <PageHead kicker="Make your own" title="Workshop" sub="Write instructions, pick tools, choose teammates. Your agents are saved in this browser and work in every conversation." />
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <aside className="space-y-4">
          <button className="btn btn-sun w-full" onClick={() => { setA(blank()); setEditing(null); router.replace("/workshop"); }}>Start from scratch</button>
          <div className="card-soft p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-3">Templates</div>
            {WORKSHOP_TEMPLATES.map((t) => (
              <button key={t.name} onClick={() => { setA({ ...t, id: "", builtIn: false }); setEditing(null); }} className="flex w-full items-center gap-2 rounded-xl p-2 text-left hover:bg-paper-2">
                <AgentBadge agent={t} size={28} /><span><span className="block text-sm font-semibold">{t.name}</span><span className="block text-xs text-ink-3">{t.role}</span></span>
              </button>
            ))}
          </div>
          <div className="card-soft p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-3">Your agents</div>
            {mounted && custom.length === 0 && <p className="p-2 text-sm text-ink-3">None yet.</p>}
            {mounted && custom.map((c) => (
              <button key={c.id} onClick={() => { setA(c); setEditing(c.id); router.replace(`/workshop?edit=${c.id}`); }} className={`flex w-full items-center gap-2 rounded-xl p-2 text-left ${editing === c.id ? "bg-sun-soft" : "hover:bg-paper-2"}`}>
                <AgentBadge agent={c} size={28} /><span className="text-sm font-semibold">{c.name}</span>
              </button>
            ))}
          </div>
        </aside>

        <div className="card space-y-6 p-6">
          <div className="flex flex-wrap items-center gap-4">
            <AgentBadge agent={a} size={64} />
            <div className="min-w-0 flex-1 space-y-2">
              <input className="input display text-2xl" placeholder="Agent name" value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} />
              <input className="input text-sm" placeholder="One-line role, e.g. “Buys dips in blue chips”" value={a.role} onChange={(e) => setA({ ...a, role: e.target.value })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            <div><div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-3">Glyph</div><div className="flex flex-wrap gap-1">{GLYPHS.map((g) => <button key={g} onClick={() => setA({ ...a, glyph: g })} className={`h-9 w-9 rounded-lg border ${a.glyph === g ? "border-line bg-sun" : "border-line-soft"}`}>{g}</button>)}</div></div>
            <div><div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-3">Colour</div><div className="flex gap-1">{Object.keys(HUE_BG).map((h) => <button key={h} onClick={() => setA({ ...a, hue: h })} className={`h-9 w-9 rounded-lg border ${HUE_BG[h]} ${a.hue === h ? "border-line ring-2 ring-sun" : "border-line-soft"}`} aria-label={h} />)}</div></div>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-3">Instructions</div>
            <textarea className="input min-h-[160px]" placeholder="Describe how this agent should think and act. Example: “Only buy tokens with over $1M liquidity. Keep each buy under 20 USDC. Always show a token report first.”" value={a.instructions} onChange={(e) => setA({ ...a, instructions: e.target.value })} />
            <p className="mt-1 text-xs text-ink-3">House rules about safety and approvals are always added for you.</p>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-ink-3">Tools ({a.tools.length})</span><span className="relative"><Search size={14} className="absolute left-2 top-2 text-ink-3" /><input className="input !py-1 !pl-7 text-sm" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} /></span></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {TOOL_NAMES.filter((t) => !filter || (TOOL_LABELS[t].label + t).toLowerCase().includes(filter.toLowerCase())).map((t) => (
                <label key={t} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 ${a.tools.includes(t) ? "border-line bg-sun-soft" : "border-line-soft"}`}>
                  <input type="checkbox" className="mt-1 accent-[var(--clay)]" checked={a.tools.includes(t)} onChange={() => toggleTool(t)} />
                  <span><span className="block text-sm font-semibold">{TOOL_LABELS[t].label} {TOOL_LABELS[t].writes && <span className="tag !py-0 !text-[10px]">needs approval</span>}</span><span className="block text-xs text-ink-3">{TOOL_LABELS[t].blurb}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-3">Hands off to</div>
            <div className="flex flex-wrap gap-2">{all.filter((x) => x.id !== editing).map((x) => <button key={x.id} onClick={() => toggleHand(x.id)} className={`tag ${a.handoffs.includes(x.id) ? "!bg-sun" : ""}`}>{x.glyph} @{x.id}</button>)}</div>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-3">Conversation starters</div>
            {[0, 1, 2].map((i) => <input key={i} className="input mb-2 text-sm" placeholder={`Starter ${i + 1}`} value={a.starters[i] ?? ""} onChange={(e) => { const s = [...a.starters]; s[i] = e.target.value; setA({ ...a, starters: s }); }} />)}
          </div>
          {err && <p className="text-sm font-semibold text-bad">{err}</p>}
          <div className="flex flex-wrap gap-2 border-t border-dashed border-line-soft pt-4">
            <button className="btn btn-clay" onClick={commit}><Save size={16} /> {saved ? "Saved!" : editing ? "Save changes" : "Create agent"}</button>
            {editing && <Link href={`/app?agent=${editing}`} className="btn"><MessagesSquare size={16} /> Talk to it</Link>}
            {editing && <button className="btn btn-ghost text-bad" onClick={() => { remove(editing); setA(blank()); setEditing(null); router.replace("/workshop"); }}><Trash2 size={16} /> Delete</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function WorkshopPage() { return <Suspense><Workshop /></Suspense>; }
