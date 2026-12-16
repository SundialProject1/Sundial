"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAgents, AgentBadge } from "@/lib/useAgents";
import { fmtDate, timeAgo } from "@/lib/format";
import { Empty, PageHead, useMounted } from "@/components/ui";

export default function HistoryPage() {
  const mounted = useMounted();
  const chats = useStore((s) => s.chats);
  const del = useStore((s) => s.deleteChat);
  const { byId } = useAgents();
  const [q, setQ] = useState("");
  const list = useMemo(() => Object.values(chats).filter((c) => !q || c.title.toLowerCase().includes(q.toLowerCase()) || c.messages.some((m) => m.content.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.updatedAt - a.updatedAt), [chats, q]);
  const actions = useMemo(() => Object.values(chats).flatMap((c) => c.messages.flatMap((m) => (m.parts ?? []).filter((p) => p.type === "action").map((p) => ({ chat: c, p: p as Extract<NonNullable<typeof m.parts>[number], { type: "action" }>, ts: m.ts })))).sort((a, b) => b.ts - a.ts), [chats]);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHead kicker="Everything you've asked" title="History" right={<input className="input sm:w-72" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} />} />
      {!mounted ? null : list.length === 0 ? <Empty title="No conversations yet"><Link href="/app" className="underline">Start one</Link></Empty> : (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="card overflow-hidden">
            {list.map((c) => { const a = byId[c.agentId] ?? byId.sundial; return (
              <div key={c.id} className="group flex items-center gap-3 border-b border-line-soft px-4 py-3 hover:bg-paper-2">
                <AgentBadge agent={a} size={32} />
                <Link href={`/app?chat=${c.id}`} className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.title}</span><span className="block text-xs text-ink-3">{a.name} · {c.messages.length} messages · {timeAgo(c.updatedAt)}</span></Link>
                <button className="opacity-0 group-hover:opacity-100" onClick={() => del(c.id)} aria-label="Delete"><Trash2 size={15} /></button>
              </div>
            ); })}
          </div>
          <div className="card overflow-hidden">
            <div className="border-b border-line px-4 py-3 display text-xl">Actions</div>
            {actions.length === 0 ? <p className="p-4 text-sm text-ink-3">Prepared swaps, sends, wraps, and approvals appear here.</p> : actions.map(({ chat, p, ts }, i) => (
              <Link key={i} href={p.hash ? `/tx/${p.hash}` : `/app?chat=${chat.id}`} className="flex items-center justify-between border-b border-line-soft px-4 py-2.5 text-sm hover:bg-paper-2">
                <span><span className="block font-semibold">{p.action.title}</span><span className="text-xs text-ink-3">{fmtDate(ts)}</span></span>
                <span className={`tag ${p.status === "sent" ? "!bg-ok !text-white" : p.status === "failed" ? "!bg-bad !text-white" : p.status === "pending" ? "!bg-sun" : ""}`}>{p.status}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
