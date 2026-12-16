"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ExternalLink, MessageCircle } from "lucide-react";
import { useApi } from "@/lib/useApi";
import type { TxDetail } from "@/lib/chain";
import { EXPLORER } from "@/lib/constants";
import { fmtNum, short } from "@/lib/format";
import { Empty, PageHead, Spinner } from "@/components/ui";

export default function TxPage() {
  const { hash } = useParams<{ hash: string }>();
  const { data: tx, error } = useApi<TxDetail>(`/api/tx/${hash}`);
  if (error) return <div className="mx-auto max-w-3xl px-4 py-12"><Empty title="Transaction not found">{error}</Empty></div>;
  if (!tx) return <div className="flex justify-center py-24"><Spinner size={28} /></div>;
  const status = tx.err ? { t: "Failed", c: "!border-bad/30 !bg-bad/10 !text-bad" } : { t: "Success", c: "!border-ok/25 !bg-ok/10 !text-ok" };
  const row = (k: string, v: React.ReactNode) => <div className="flex flex-col gap-0.5 border-b border-line-soft py-3 last:border-0 sm:flex-row sm:items-center sm:gap-4"><span className="w-36 shrink-0 text-sm text-ink-3">{k}</span><span className="min-w-0 break-all text-sm">{v}</span></div>;
  const sign = (n: number) => (n > 0 ? "+" : "−");
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      <PageHead kicker="Transaction" title={tx.summary} right={<div className="flex gap-2"><Link href={`/app?agent=ledger&q=${encodeURIComponent("Explain transaction " + tx.hash)}`} className="btn btn-sm"><MessageCircle size={14} /> Explain</Link><a href={EXPLORER(tx.hash)} target="_blank" rel="noreferrer" className="btn btn-sm">Solscan <ExternalLink size={13} /></a></div>} />
      <div className="card px-6 py-2">
        {row("Signature", <span className="mono">{tx.hash}</span>)}
        {row("Status", <span className="flex flex-wrap items-center gap-2"><span className={`tag ${status.c}`}>{status.t}</span>{tx.errText && <span className="mono text-xs text-bad">{tx.errText}</span>}</span>)}
        {row("Slot", <span className="mono">{tx.slot.toLocaleString()}</span>)}
        {row("Time", tx.timestamp ? new Date(tx.timestamp).toLocaleString() : "—")}
        {row("Fee payer", <Link className="mono text-clay underline" href={`/account/${tx.feePayer}`}>{tx.feePayer}</Link>)}
        {tx.signers.length > 1 && row("Other signers", <span className="mono">{tx.signers.slice(1).map((s) => short(s, 6)).join(", ")}</span>)}
        {row("Network fee", <span className="mono">{fmtNum(tx.fee, 9)} SOL{tx.computeUnits ? ` · ${tx.computeUnits.toLocaleString()} compute units` : ""}</span>)}
        {row("Programs", <span className="flex flex-wrap gap-1.5">{tx.programs.map((p) => <Link key={p.id} href={`/account/${p.id}`} className="tag !bg-card hover:border-clay">{p.label ?? short(p.id, 4)}</Link>)}</span>)}
        {row("Version", <span className="mono">{tx.version}</span>)}
      </div>
      <div className="card mt-5 overflow-hidden">
        <div className="border-b border-line-soft px-5 py-3 display text-lg">Token balance changes</div>
        {tx.tokenMoves.length === 0 ? <p className="p-5 text-sm text-ink-3">None</p> : tx.tokenMoves.map((m, i) => (
          <div key={i} className="flex flex-wrap items-center gap-3 border-b border-line-soft px-5 py-3 text-sm last:border-0">
            <Link className="mono text-ink-2 underline" href={`/account/${m.owner}`}>{short(m.owner, 5)}</Link>
            <span className={`mono ml-auto font-semibold ${m.change > 0 ? "text-ok" : ""}`}>{sign(m.change)}{fmtNum(Math.abs(m.change))} <Link href={`/markets/${m.mint}`} className="text-clay">{m.symbol}</Link></span>
          </div>
        ))}
      </div>
      <div className="card mt-5 overflow-hidden">
        <div className="border-b border-line-soft px-5 py-3 display text-lg">SOL balance changes</div>
        {tx.solMoves.length === 0 ? <p className="p-5 text-sm text-ink-3">None</p> : tx.solMoves.map((m, i) => (
          <div key={i} className="flex flex-wrap items-center gap-3 border-b border-line-soft px-5 py-3 text-sm last:border-0">
            <Link className="mono text-ink-2 underline" href={`/account/${m.account}`}>{short(m.account, 5)}</Link>
            <span className={`mono ml-auto font-semibold ${m.change > 0 ? "text-ok" : ""}`}>{sign(m.change)}{fmtNum(Math.abs(m.change), 9)} SOL</span>
          </div>
        ))}
      </div>
      {tx.logs.length > 0 && (
        <details className="card mt-5 p-5"><summary className="cursor-pointer text-sm font-semibold">Program logs ({tx.logCount})</summary><pre className="mono mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-paper-2 p-3 text-xs">{tx.logs.join("\n")}</pre></details>
      )}
    </div>
  );
}
