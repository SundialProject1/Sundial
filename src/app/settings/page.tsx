"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { useAgents } from "@/lib/useAgents";
import { PageHead, Segmented, useMounted } from "@/components/ui";
import { CHAIN_NAME, NETWORK } from "@/lib/constants";

export default function Settings() {
  const mounted = useMounted();
  const s = useStore();
  const { all } = useAgents();
  const [confirm, setConfirm] = useState(false);
  if (!mounted) return null;
  const row = (t: string, d: string, c: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft py-5 last:border-0"><div><div className="font-semibold">{t}</div><div className="text-sm text-ink-3">{d}</div></div>{c}</div>
  );
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <PageHead kicker="Make it yours" title="Settings" />
      <div className="card px-6">
        {row("Network", `Sundial is set to ${CHAIN_NAME}. The app owner switches mainnet/devnet with NEXT_PUBLIC_NETWORK.`, <span className="tag">{NETWORK}</span>)}
        {row("Swap slippage", "How far the price may move before a swap is cancelled.", <Segmented value={String(s.slippageBps) as "50"} onChange={(v) => s.setSlippage(Number(v))} options={[{ value: "10" as "50", label: "0.1%" }, { value: "50", label: "0.5%" }, { value: "100" as "50", label: "1%" }, { value: "300" as "50", label: "3%" }]} />)}
        {row("Default agent", "Who greets you in a new conversation.", <select className="input w-48" value={s.defaultAgent} onChange={(e) => s.setDefaultAgent(e.target.value)}>{all.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>)}
        {row("Clear local data", "Deletes conversations, custom agents, Ray records, and API key list from this browser.", confirm ? <span className="flex gap-2"><button className="btn btn-sm btn-clay" onClick={() => { s.reset(); setConfirm(false); }}>Yes, clear</button><button className="btn btn-sm" onClick={() => setConfirm(false)}>Cancel</button></span> : <button className="btn btn-sm" onClick={() => setConfirm(true)}>Clear…</button>)}
      </div>
    </div>
  );
}
