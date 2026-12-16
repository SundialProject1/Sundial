"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useWallet, errorText } from "@/lib/wallet";
import { useRays, authHeaders, sessionToken, raysChanged } from "@/lib/useRays";
import { ArrowUp, Plus, Trash2, Wrench, ChevronDown, Sparkles, Square } from "lucide-react";
import { useStore, type ChatMessage, type Part } from "@/lib/store";
import { useAgents, AgentBadge } from "@/lib/useAgents";
import { TOOL_LABELS } from "@/lib/tool-names";
import { RAY_PER_MESSAGE } from "@/lib/constants";
import { uid, timeAgo } from "@/lib/format";
import type { PendingAction } from "@/lib/actions";
import ActionCard from "./ActionCard";
import { useMounted, Spinner } from "./ui";
import type { AgentConfig } from "@/lib/agents";

function partsToText(m: ChatMessage) {
  if (m.role === "user") return m.content;
  const lines: string[] = [];
  for (const p of m.parts ?? []) {
    if (p.type === "text") lines.push(p.text);
    if (p.type === "action") {
      const a = p.action;
      if (p.status === "sent") lines.push(`[System note: the person approved "${a.title}" and it was confirmed on Solana. Transaction signature ${p.hash}.]`);
      else if (p.status === "declined") lines.push(`[System note: the person declined "${a.title}". Nothing was sent.]`);
      else if (p.status === "failed") lines.push(`[System note: "${a.title}" failed: ${p.error}.]`);
      else lines.push(`[System note: "${a.title}" was prepared and is awaiting approval.]`);
    }
  }
  return lines.join("\n").trim() || "(no reply)";
}

export default function Chat() {
  const params = useSearchParams();
  const router = useRouter();
  const mounted = useMounted();
  const { address } = useWallet();
  const wallet = address ?? null;
  const { all, byId } = useAgents();
  const store = useStore();
  const chats = useMemo(() => Object.values(store.chats).sort((a, b) => b.updatedAt - a.updatedAt), [store.chats]);

  const chatId = params.get("chat");
  const chat = chatId ? store.chats[chatId] : undefined;
  const [agentId, setAgentId] = useState<string>(params.get("agent") || store.defaultAgent);
  const agent: AgentConfig = byId[chat?.agentId ?? agentId] ?? byId.sundial;

  const [input, setInput] = useState(params.get("q") ?? "");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"claude" | "gemini" | "offline" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rays = useRays();
  const [pickerOpen, setPickerOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [chat?.messages]);
  useEffect(() => { const a = params.get("agent"); if (a && byId[a]) setAgentId(a); }, [params, byId]);

  const mention = input.match(/(?:^|\s)@([a-z0-9-]*)$/i);
  const mentionList = mention ? all.filter((a) => a.id.startsWith(mention[1].toLowerCase()) || a.name.toLowerCase().startsWith(mention[1].toLowerCase())) : [];

  function pickMention(a: AgentConfig) {
    setInput((v) => v.replace(/@([a-z0-9-]*)$/i, "").trimEnd() + (v.trim() === "@" + (mention?.[1] ?? "") ? "" : " "));
    switchAgent(a.id);
  }
  function switchAgent(id: string) {
    setAgentId(id);
    if (chat) useStore.setState((s) => ({ chats: { ...s.chats, [chat.id]: { ...chat, agentId: id } } }));
    setPickerOpen(false);
  }

  async function send(textArg?: string) {
    let text = (textArg ?? input).trim();
    if (!text || busy) return;
    // inline @agent at start switches agent for this message onward
    const lead = text.match(/^@([a-z0-9-]+)\s+/i);
    let useAgent = agent;
    if (lead && byId[lead[1].toLowerCase()]) { useAgent = byId[lead[1].toLowerCase()]; text = text.slice(lead[0].length); setAgentId(useAgent.id); }

    // Rays are charged by the server: signed-in wallets spend their balance, everyone else gets a small daily allowance.
    if (rays.status?.enforced && wallet && !sessionToken(wallet)) {
      try { await rays.signIn(); } catch (e) { setNotice(`Sign in with your wallet to use your Rays: ${errorText(e)}`); return; }
    }
    setNotice(null);

    let c = chat;
    if (!c) { c = store.newChat(useAgent.id, wallet); router.replace(`/app?chat=${c.id}`); }
    else if (c.agentId !== useAgent.id) useStore.setState((s) => ({ chats: { ...s.chats, [c!.id]: { ...c!, agentId: useAgent.id } } }));
    const cid = c.id;
    const userMsg: ChatMessage = { id: uid("m_"), role: "user", content: text, ts: Date.now() };
    store.upsertMessage(cid, userMsg);
    const asst: ChatMessage = { id: uid("m_"), role: "assistant", content: "", parts: [], ts: Date.now(), agentId: useAgent.id, agentName: useAgent.name };
    store.upsertMessage(cid, asst);
    setInput("");
    setBusy(true);

    const history = [...(useStore.getState().chats[cid]?.messages ?? [])].filter((m) => m.id !== asst.id).slice(-30).map((m) => ({ role: m.role, content: partsToText(m) }));
    const patch = (fn: (parts: Part[]) => Part[]) => store.updateMessage(cid, asst.id, (m) => ({ ...m, parts: fn(m.parts ?? []) }));

    const ac = new AbortController(); abortRef.current = ac;
    try {
      const res = await fetch("/api/chat", {
        method: "POST", signal: ac.signal, headers: { "content-type": "application/json", ...authHeaders(wallet) },
        body: JSON.stringify({
          messages: history, wallet,
          agent: { id: useAgent.id, name: useAgent.name, instructions: useAgent.instructions, tools: useAgent.tools, handoffs: useAgent.handoffs },
          roster: all.filter((a) => a.id !== useAgent.id).map((a) => ({ id: a.id, name: a.name, role: a.role })),
        }),
      });
      if (res.status === 402) {
        const j = await res.json().catch(() => ({ error: "Out of Rays." }));
        setNotice(j.error);
        patch((ps) => [...ps, { type: "text", text: `**${j.error}** [Get Rays](/rays)` }]);
        return;
      }
      if (!res.ok || !res.body) throw new Error((await res.text()) || `HTTP ${res.status}`);
      if (res.headers.get("x-rays-left")) raysChanged();
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      const toolIndex: Record<string, string> = {};
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "mode") setMode(ev.mode);
          else if (ev.type === "text") patch((ps) => { const last = ps[ps.length - 1]; return last?.type === "text" ? [...ps.slice(0, -1), { ...last, text: last.text + ev.delta }] : [...ps, { type: "text", text: ev.delta }]; });
          else if (ev.type === "tool_start") { toolIndex[ev.id] = ev.name; patch((ps) => [...ps, { type: "tool", name: ev.name, input: ev.input, status: "running" }]); }
          else if (ev.type === "tool_end") patch((ps) => { const i = ps.map((p, j) => [p, j] as const).reverse().find(([p]) => p.type === "tool" && p.name === toolIndex[ev.id] && p.status === "running")?.[1]; if (i == null) return ps; const copy = [...ps]; copy[i] = { ...(copy[i] as Extract<Part, { type: "tool" }>), output: ev.output, status: ev.isError ? "error" : "done" }; return copy; });
          else if (ev.type === "action") patch((ps) => [...ps, { type: "action", action: ev.action as PendingAction, status: "pending" }]);
          else if (ev.type === "error") patch((ps) => [...ps, { type: "text", text: `\n\n**Something went wrong:** ${ev.message}` }]);
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") patch((ps) => [...ps, { type: "text", text: `**Couldn't reach the agent:** ${e instanceof Error ? e.message : String(e)}` }]);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  function setActionResult(msgId: string, idx: number, r: { status: "pending" | "sent" | "failed" | "declined"; hash?: string; error?: string }) {
    if (!chat) return;
    store.updateMessage(chat.id, msgId, (m) => ({ ...m, parts: (m.parts ?? []).map((p, i) => (i === idx && p.type === "action" ? { ...p, ...r } : p)) }));
  }

  if (!mounted) return <div className="flex h-[70vh] items-center justify-center"><Spinner size={28} /></div>;

  return (
    <div className="mx-auto grid h-[calc(100dvh-3.5rem)] max-w-7xl gap-4 px-4 py-4 pb-24 md:grid-cols-[250px_1fr] md:px-6 lg:pb-4">
      {/* Conversations */}
      <aside className="hidden flex-col gap-3 overflow-hidden md:flex">
        <button className="btn btn-sun w-full" onClick={() => { router.push(`/app?agent=${agent.id}`); }}><Plus size={16} /> New conversation</button>
        <div className="card-soft scrollbar-thin flex-1 overflow-y-auto p-2">
          {chats.length === 0 && <p className="p-3 text-sm text-ink-3">Your conversations will show up here.</p>}
          {chats.map((c) => {
            const a = byId[c.agentId] ?? byId.sundial;
            return (
              <div key={c.id} className={`group flex items-center gap-2 rounded-xl p-2 ${c.id === chatId ? "bg-card shadow-[var(--shadow-sm)] ring-1 ring-line" : "hover:bg-paper-2"}`}>
                <Link href={`/app?chat=${c.id}`} className="flex min-w-0 flex-1 items-center gap-2">
                  <AgentBadge agent={a} size={26} />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{c.title}</span><span className="block text-[11px] text-ink-3">{a.name} · {timeAgo(c.updatedAt)}</span></span>
                </Link>
                <button className="opacity-0 group-hover:opacity-100" aria-label="Delete" onClick={() => { store.deleteChat(c.id); if (c.id === chatId) router.push("/app"); }}><Trash2 size={14} /></button>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Thread */}
      <section className="card flex min-h-0 flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line-soft px-4 py-3">
          <div className="relative">
            <button className="flex items-center gap-2 rounded-xl px-1 py-0.5 hover:bg-paper-2" onClick={() => setPickerOpen((o) => !o)}>
              <AgentBadge agent={agent} size={34} />
              <span className="text-left"><span className="display block text-lg leading-tight">{agent.name}</span><span className="block text-xs text-ink-3">{agent.role}</span></span>
              <ChevronDown size={16} />
            </button>
            {pickerOpen && (
              <div className="card absolute left-0 z-30 mt-2 w-80 p-2 shadow-[var(--shadow-lg)] rise">
                {all.map((a) => (
                  <button key={a.id} onClick={() => switchAgent(a.id)} className={`flex w-full items-center gap-3 rounded-xl p-2 text-left ${a.id === agent.id ? "bg-sun-soft" : "hover:bg-paper-2"}`}>
                    <AgentBadge agent={a} size={30} /><span><span className="block font-semibold">{a.name} <span className="mono text-xs text-ink-3">@{a.id}</span></span><span className="block text-xs text-ink-3">{a.role}</span></span>
                  </button>
                ))}
                <Link href="/workshop" className="mt-1 flex items-center gap-2 rounded-xl p-2 text-sm font-semibold hover:bg-paper-2"><Wrench size={15} /> Build a new agent</Link>
              </div>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {mode === "offline" && <span className="tag" title="Set GEMINI_API_KEY (free) or ANTHROPIC_API_KEY on the server to enable full AI">Built-in mode</span>}
            <button className="btn btn-sm md:hidden" onClick={() => router.push(`/app?agent=${agent.id}`)}><Plus size={14} /></button>
          </div>
        </div>

        <div ref={scrollRef} className="scrollbar-thin flex-1 overflow-y-auto px-4 py-5 md:px-8">
          {!chat || chat.messages.length === 0 ? (
            <div className="mx-auto flex max-w-xl flex-col items-center pt-8 text-center">
              <AgentBadge agent={agent} size={64} />
              <h2 className="mt-5 text-3xl font-semibold">Hi, I&apos;m {agent.name}.</h2>
              <p className="mt-2 text-ink-2">{agent.blurb}</p>
              {!wallet && <p className="mt-3 text-sm text-ink-3">Connect a wallet to work with your balances. Research works without one.</p>}
              <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
                {agent.starters.map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-xl border border-line bg-card p-3 text-left text-sm font-medium text-ink-2 shadow-[var(--shadow-sm)] transition hover:border-clay hover:bg-sun-soft hover:text-ink">{s}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {chat.messages.map((m) => m.role === "user" ? (
                <div key={m.id} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-white rise">{m.content}</div>
              ) : (
                <div key={m.id} className="flex gap-3 rise">
                  <AgentBadge agent={byId[m.agentId ?? ""] ?? agent} size={30} />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 text-xs font-bold text-ink-3">{m.agentName}</div>
                    {(m.parts ?? []).length === 0 && <div className="flex items-center gap-2 text-ink-3"><span className="blink">●</span> thinking…</div>}
                    {(m.parts ?? []).map((p, i) => {
                      if (p.type === "text") return <div key={i} className="prose-sundial leading-relaxed"><ReactMarkdown remarkPlugins={[remarkGfm]}>{p.text}</ReactMarkdown></div>;
                      if (p.type === "tool") return (
                        <details key={i} className="my-1.5 w-fit max-w-full rounded-lg border border-line bg-paper px-3 py-1.5 text-[13px]">
                          <summary className="cursor-pointer select-none font-semibold">
                            {p.status === "running" ? <Spinner size={12} /> : p.status === "error" ? <span className="text-bad">✕</span> : <span className="text-ok">✓</span>} {TOOL_LABELS[p.name]?.label ?? p.name}
                          </summary>
                          <pre className="mono mt-2 max-h-60 overflow-auto whitespace-pre-wrap text-xs text-ink-2">{p.output ?? JSON.stringify(p.input, null, 2)}</pre>
                        </details>
                      );
                      return <ActionCard key={i} action={p.action} status={p.status} hash={p.hash} error={p.error} onResult={(r) => setActionResult(m.id, i, r)} />;
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-line-soft p-3 md:p-4">
          {notice && <div className="mb-2 flex items-center justify-between rounded-xl bg-sun-soft px-3 py-2 text-sm font-semibold">{notice} <Link className="btn btn-sm" href="/rays">Top up</Link></div>}
          <div className="relative mx-auto max-w-3xl">
            {mentionList.length > 0 && (
              <div className="card absolute bottom-full left-0 mb-2 w-72 p-1.5 shadow-[var(--shadow-lg)]">
                {mentionList.map((a) => (
                  <button key={a.id} onClick={() => pickMention(a)} className="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-paper-2"><AgentBadge agent={a} size={24} /><span className="text-sm font-semibold">{a.name}</span><span className="mono text-xs text-ink-3">@{a.id}</span></button>
                ))}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 rounded-2xl border border-line bg-card p-2 shadow-[var(--shadow)] transition focus-within:border-clay focus-within:ring-4 focus-within:ring-[var(--ring)]">
              <textarea
                value={input} onChange={(e) => setInput(e.target.value)} rows={1}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (mentionList.length) pickMention(mentionList[0]); else send(); } }}
                placeholder={`Ask ${agent.name} anything… type @ to switch agents`}
                className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 outline-none placeholder:text-ink-3"
              />
              {busy ? (
                <button type="button" className="btn btn-ink !rounded-xl !p-3" onClick={() => abortRef.current?.abort()} aria-label="Stop"><Square size={18} /></button>
              ) : (
                <button type="submit" className="btn btn-clay !rounded-xl !p-3" disabled={!input.trim()} aria-label="Send"><ArrowUp size={18} /></button>
              )}
            </form>
            <div className="mt-1.5 flex items-center justify-between px-2 text-[11px] text-ink-3">
              <span>Agents prepare transactions. You approve each one in your wallet.</span>
              <span className="flex items-center gap-1"><Sparkles size={11} /> {RAY_PER_MESSAGE} Ray / message</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
