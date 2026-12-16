"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Copy, Check, ExternalLink, RefreshCw, Send, Download, ArrowLeftRight, Recycle } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApi, callTool } from "@/lib/useApi";
import type { Portfolio, Holding, TxSummary } from "@/lib/chain";
import { fmtNum, fmtUsd, short, timeAgo } from "@/lib/format";
import { EXPLORER, EXPLORER_ACCOUNT, FAUCET_URL, CHAIN_NAME, isBase58Address } from "@/lib/constants";
import { useWallet, errorText } from "@/lib/wallet";
import { useStore } from "@/lib/store";
import { Change, Segmented, Spinner, TokenIcon, Empty } from "./ui";

function Holdings({ list }: { list: Holding[] }) {
  if (!list.length) return <p className="p-8 text-center text-sm text-ink-3">Nothing here yet.</p>;
  return (
    <div>
      {list.map((h) => (
        <div key={h.id} className="group flex items-center gap-3 border-b border-line-soft px-5 py-3 last:border-0 hover:bg-paper/70">
          <Link href={`/markets/${h.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <TokenIcon src={h.icon} symbol={h.symbol} />
            <span className="min-w-0 flex-1"><span className="font-semibold">{h.symbol}</span>{h.verified && h.kind !== "native" && <span className="ml-1 text-xs text-clay" title="Verified">✓</span>}<span className="block truncate text-xs text-ink-3">{fmtNum(h.amount)} · {h.name}</span></span>
          </Link>
          <span className="text-right"><span className="mono block font-semibold">{h.usdPrice != null ? fmtUsd(h.usdValue) : "—"}</span>{h.change24h != null ? <Change v={h.change24h} className="text-xs" /> : <span className="text-xs text-ink-3">{h.usdPrice != null ? fmtUsd(h.usdPrice) : "no price"}</span>}</span>
        </div>
      ))}
    </div>
  );
}

function Panel({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sun-soft text-clay">{icon}</span><span className="display text-lg">{title}</span></div>
      {children}
    </div>
  );
}

function useRun(onDone: () => void) {
  const { address, sendAction } = useWallet();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  async function run(tool: string, input: Record<string, unknown>) {
    if (!address) return;
    setBusy(true); setMsg(null);
    try {
      const r = await callTool(tool, input, address);
      if (r.isError || !r.action) throw new Error(r.text);
      const hashes = await sendAction(r.action);
      setMsg({ ok: true, t: "Done.", hash: hashes.at(-1) }); onDone();
      return true;
    } catch (e) { setMsg({ ok: false, t: errorText(e) }); return false; } finally { setBusy(false); }
  }
  return { busy, msg, run };
}

function WrapPanel({ p, onDone }: { p: Portfolio; onDone: () => void }) {
  const [dir, setDir] = useState<"wrap" | "unwrap">("wrap");
  const [amt, setAmt] = useState("");
  const { busy, msg, run } = useRun(onDone);
  const wsol = p.holdings.find((h) => h.symbol === "wSOL");
  return (
    <Panel icon={<ArrowLeftRight size={16} />} title="Wrap SOL">
      <p className="mt-2 text-sm text-ink-2">Some programs need wSOL, the SPL-token form of SOL. Swaps wrap automatically, so you rarely need this. Unwrapping returns your whole wSOL balance.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="card-soft p-3"><div className="kicker">SOL</div><div className="mono mt-1 font-semibold">{fmtNum(p.native)}</div></div>
        <div className="card-soft p-3"><div className="kicker">wSOL</div><div className="mono mt-1 font-semibold">{fmtNum(wsol?.amount ?? 0)}</div></div>
      </div>
      <div className="mt-3"><Segmented value={dir} onChange={setDir} options={[{ value: "wrap", label: "Wrap" }, { value: "unwrap", label: "Unwrap all" }]} /></div>
      <div className="mt-3 flex gap-2">
        {dir === "wrap" && <input className="input mono" inputMode="decimal" placeholder="SOL amount" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} />}
        <button className={`btn btn-sun ${dir === "unwrap" ? "w-full" : ""}`} disabled={busy || (dir === "wrap" ? !parseFloat(amt) : !wsol)} onClick={async () => { if (await run("prepare_wrap", dir === "wrap" ? { direction: "wrap", amount: parseFloat(amt) } : { direction: "unwrap" })) setAmt(""); }}>{busy ? <Spinner /> : dir === "wrap" ? "Wrap" : `Unwrap ${fmtNum(wsol?.amount ?? 0)} wSOL`}</button>
      </div>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.t} {msg.hash && <a className="underline" href={EXPLORER(msg.hash)} target="_blank" rel="noreferrer">receipt</a>}</p>}
    </Panel>
  );
}

function RentPanel({ p, onDone }: { p: Portfolio; onDone: () => void }) {
  const { busy, msg, run } = useRun(onDone);
  if (!p.emptyAccounts && !msg) return null;
  return (
    <Panel icon={<Recycle size={16} />} title="Reclaim rent">
      <p className="mt-2 text-sm text-ink-2">{p.emptyAccounts ? <>You have <b>{p.emptyAccounts}</b> empty token account{p.emptyAccounts > 1 ? "s" : ""}. Closing {p.emptyAccounts > 1 ? "them" : "it"} returns about <b>{fmtNum(p.emptyAccounts * 0.00203928)} SOL</b> of rent.</> : "All empty token accounts are closed."}</p>
      {p.emptyAccounts > 0 && <button className="btn btn-sun mt-3 w-full" disabled={busy} onClick={() => run("prepare_close_empty", {})}>{busy ? <><Spinner /> Confirm in wallet…</> : "Close empty accounts"}</button>}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.t} {msg.hash && <a className="underline" href={EXPLORER(msg.hash)} target="_blank" rel="noreferrer">receipt</a>}</p>}
    </Panel>
  );
}

function SendPanel({ onDone }: { onDone: () => void }) {
  const [to, setTo] = useState(""); const [amt, setAmt] = useState(""); const [tok, setTok] = useState("SOL");
  const { busy, msg, run } = useRun(onDone);
  return (
    <Panel icon={<Send size={16} />} title="Send">
      <div className="mt-3 space-y-2">
        <input className="input mono text-sm" placeholder="Recipient wallet address" value={to} onChange={(e) => setTo(e.target.value.trim())} />
        <div className="flex gap-2">
          <input className="input mono" inputMode="decimal" placeholder="Amount" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} />
          <input className="input w-32" placeholder="Token" value={tok} onChange={(e) => setTok(e.target.value)} />
        </div>
        <button className="btn btn-clay w-full" disabled={busy || !isBase58Address(to) || !parseFloat(amt)} onClick={async () => { if (await run("prepare_transfer", { to, amount: parseFloat(amt), token: tok.trim() || "SOL" })) setAmt(""); }}>{busy ? <><Spinner /> Confirm in wallet…</> : "Send"}</button>
      </div>
      {msg && (msg.ok ? <a href={msg.hash ? EXPLORER(msg.hash) : "#"} target="_blank" rel="noreferrer" className="mt-2 block text-sm font-semibold text-ok underline">Sent! View on Solscan</a> : <p className="mt-2 text-sm text-bad">{msg.t}</p>)}
    </Panel>
  );
}

export default function PortfolioView({ address, own }: { address: string; own: boolean }) {
  const { data: p, loading, error, reload } = useApi<Portfolio>(`/api/portfolio/${address}`, [], 30000);
  const { data: act, error: actErr } = useApi<{ txs: TxSummary[]; unavailable?: boolean }>(`/api/activity/${address}?limit=15`, [p?.fetchedAt]);
  const chats = useStore((s) => s.chats);
  const local = Object.values(chats).filter((c) => c.wallet === address).flatMap((c) => c.messages.flatMap((m) => (m.parts ?? []).flatMap((pt) => (pt.type === "action" && pt.hash ? [{ hash: pt.hash, title: pt.action.title, ts: m.ts, ok: pt.status === "sent" }] : [])))).sort((a, b) => b.ts - a.ts).slice(0, 15);
  const [tab, setTab] = useState<"tokens" | "stables" | "staked">("tokens");
  const [copied, setCopied] = useState(false);
  const [chart, setChart] = useState<{ t: number; v: number }[] | null>(null);
  useEffect(() => { callTool<{ points: { t: number; p: number }[] }>("sol_price_history", { days: 30 }).then((r) => r.data && setChart(r.data.points.map((x) => ({ t: x.t, v: x.p })))); }, []);

  if (error && !p) return <Empty title="Couldn't load this wallet">{error}</Empty>;
  if (!p) return <div className="flex justify-center py-24"><Spinner size={28} /></div>;
  const lists = { tokens: p.holdings.filter((h) => h.kind === "token" || h.kind === "native"), stables: p.holdings.filter((h) => h.kind === "stable"), staked: p.holdings.filter((h) => h.kind === "lst") };
  const series = chart?.map((c) => ({ t: c.t, v: c.v * p.native + (p.totalUsd - p.nativeUsd) }));

  return (
    <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-5">
        <div className="card overflow-hidden">
          <div className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="kicker">Net worth</div>
                <div className="stat-num mt-1 text-5xl">{fmtUsd(p.totalUsd)}</div>
                <button className="mono mt-2 flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink" onClick={() => { navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{short(address, 6)} {copied ? <Check size={13} /> : <Copy size={13} />}</button>
              </div>
              <div className="flex gap-2">
                <button className="btn btn-sm" onClick={reload} disabled={loading} aria-label="Refresh"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /></button>
                <a className="btn btn-sm" href={EXPLORER_ACCOUNT(address)} target="_blank" rel="noreferrer">Solscan <ExternalLink size={13} /></a>
              </div>
            </div>
          </div>
          <div className="h-44 px-2">
            {series ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 5, right: 0, bottom: 0, left: 0 }}>
                  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--clay)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--clay)" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="t" hide /><YAxis hide domain={["auto", "auto"]} />
                  <Tooltip formatter={(v) => fmtUsd(Number(v))} labelFormatter={(t) => new Date(Number(t)).toLocaleDateString()} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, boxShadow: "var(--shadow)" }} />
                  <Area type="monotone" dataKey="v" stroke="var(--clay)" strokeWidth={2} fill="url(#g)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : <div className="mx-4 h-full rounded-xl bg-paper-2" />}
          </div>
          <p className="px-6 pt-1 text-xs text-ink-3">Last 30 days, valuing today&apos;s SOL balance at each day&apos;s price.</p>
          <div className="grid grid-cols-3 gap-2 p-6 pt-4 text-sm">
            {[["Tokens", p.byKind.tokens], ["Stablecoins", p.byKind.stables], ["Staked SOL", p.byKind.staked]].map(([k, v]) => (
              <div key={k as string} className="card-soft p-3"><div className="kicker">{k}</div><div className="mono mt-1 font-semibold">{fmtUsd(v as number)}</div></div>
            ))}
          </div>
        </div>
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line-soft px-5 py-3">
            <Segmented value={tab} onChange={setTab} options={[{ value: "tokens", label: `Tokens ${lists.tokens.length}` }, { value: "stables", label: `Stables ${lists.stables.length}` }, { value: "staked", label: `Staked ${lists.staked.length}` }]} />
            
          </div>
          <Holdings list={lists[tab]} />
        </div>
      </div>
      <div className="space-y-5">
        {own && (
          <Panel icon={<Download size={16} />} title="Receive">
            <p className="mt-2 text-sm text-ink-2">Send SOL or any {CHAIN_NAME} token to this address. Keep a little SOL here for fees and new token accounts.{FAUCET_URL ? " On devnet, grab free SOL from the faucet." : ""}</p>
            <div className="mono mt-3 break-all rounded-xl border border-dashed border-line-strong bg-paper p-3 text-sm">{address}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-sm" onClick={() => navigator.clipboard.writeText(address)}><Copy size={14} /> Copy</button>
              {FAUCET_URL && <a className="btn btn-sm btn-sun" href={FAUCET_URL} target="_blank" rel="noreferrer">Faucet <ExternalLink size={13} /></a>}
            </div>
          </Panel>
        )}
        {own && <SendPanel onDone={reload} />}
        {own && <RentPanel p={p} onDone={reload} />}
        {own && <WrapPanel p={p} onDone={reload} />}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line-soft px-5 py-3"><span className="display text-lg">Recent activity</span><Link href={`/app?agent=ledger&q=${encodeURIComponent("Show my recent transactions")}`} className="text-xs font-semibold text-clay">Ask Ledger</Link></div>
          {(actErr && !act) || act?.unavailable ? (
            <div>
              <p className="border-b border-line-soft bg-paper/60 px-5 py-2 text-xs text-ink-3">The RPC couldn&apos;t list history, so this shows actions signed through Sundial. <a className="font-semibold text-clay" href={EXPLORER_ACCOUNT(address)} target="_blank" rel="noreferrer">Full history ↗</a></p>
              {local.length === 0 ? <p className="p-6 text-center text-sm text-ink-3">No Sundial actions yet.</p> : local.map((t) => (
                <Link key={t.hash} href={`/tx/${t.hash}`} className="flex items-center justify-between gap-2 border-b border-line-soft px-5 py-2.5 text-sm last:border-0 hover:bg-paper/70">
                  <span className="min-w-0"><span className="block truncate font-medium">{t.title}</span><span className="mono text-xs text-ink-3">{short(t.hash, 6)}</span></span>
                  <span className="text-xs text-ink-3">{timeAgo(t.ts)}</span>
                </Link>
              ))}
            </div>
          ) : !act ? <div className="p-6 text-center"><Spinner /></div> : act.txs.length === 0 ? <p className="p-6 text-center text-sm text-ink-3">No transactions yet.</p> : act.txs.map((t) => (
            <Link key={t.hash} href={`/tx/${t.hash}`} className="flex items-center justify-between gap-2 border-b border-line-soft px-5 py-2.5 text-sm last:border-0 hover:bg-paper/70">
              <span className="min-w-0"><span className="block truncate font-medium">{t.method ?? "Transaction"}</span><span className="mono text-xs text-ink-3">{short(t.hash, 6)}</span></span>
              <span className="flex shrink-0 items-center gap-2">{t.solChange != null && Math.abs(t.solChange) >= 0.0001 && <span className={`mono text-xs ${t.solChange > 0 ? "text-ok" : ""}`}>{t.solChange > 0 ? "+" : "−"}{fmtNum(Math.abs(t.solChange))} SOL</span>}<span className={`tag ${t.err ? "!border-bad/30 !bg-bad/10 !text-bad" : "!border-ok/25 !bg-ok/10 !text-ok"}`}>{t.err ? "failed" : "ok"}</span><span className="text-xs text-ink-3">{t.timestamp ? timeAgo(t.timestamp) : ""}</span></span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
