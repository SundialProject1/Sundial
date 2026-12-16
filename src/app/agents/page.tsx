"use client";
import Link from "next/link";
import { MessagesSquare, Pencil, Wrench } from "lucide-react";
import { useAgents, AgentBadge } from "@/lib/useAgents";
import { TOOL_LABELS } from "@/lib/tool-names";
import { PageHead, useMounted } from "@/components/ui";

export default function AgentsPage() {
  const { all } = useAgents();
  const mounted = useMounted();
  const list = mounted ? all : all.filter((a) => a.builtIn);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <PageHead kicker="The crew" title="Agents" sub="Each agent has a job, a set of tools, and teammates it can hand off to. Mention one with @name in any conversation." right={<Link href="/workshop" className="btn btn-sun"><Wrench size={16} /> Build an agent</Link>} />
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => (
          <div key={a.id} className="card flex flex-col p-5">
            <div className="flex items-start gap-3">
              <AgentBadge agent={a} size={48} />
              <div className="min-w-0">
                <div className="display text-2xl leading-tight">{a.name}</div>
                <div className="mono text-xs text-ink-3">@{a.id}{!a.builtIn && " · yours"}</div>
              </div>
            </div>
            <p className="mt-3 text-sm font-semibold text-ink-2">{a.role}</p>
            <p className="mt-1 text-sm text-ink-2">{a.blurb}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {a.tools.slice(0, 7).map((t) => <span key={t} className={`tag ${TOOL_LABELS[t]?.writes ? "!bg-sun-soft" : ""}`}>{TOOL_LABELS[t]?.label ?? t}</span>)}
              {a.tools.length > 7 && <span className="tag">+{a.tools.length - 7}</span>}
            </div>
            {a.handoffs.length > 0 && <p className="mt-3 text-xs text-ink-3">Hands off to {a.handoffs.map((h) => "@" + h).join(", ")}</p>}
            <div className="mt-auto flex gap-2 pt-4">
              <Link href={`/app?agent=${a.id}`} className="btn btn-clay btn-sm"><MessagesSquare size={14} /> Talk</Link>
              <Link href={`/workshop?${a.builtIn ? "from" : "edit"}=${a.id}`} className="btn btn-sm"><Pencil size={14} /> {a.builtIn ? "Remix" : "Edit"}</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
