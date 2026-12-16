"use client";
import { useEffect, useState } from "react";
import { Flame, ExternalLink, RefreshCw } from "lucide-react";
import { EXPLORER, EXPLORER_ACCOUNT, BUYBACK_SHARE, TOKEN_SYMBOL } from "@/lib/constants";
import { fmtNum, fmtDate, short } from "@/lib/format";
import { PageHead, Spinner, Stat } from "@/components/ui";
import type { BurnLedger } from "@/lib/burns";

const big = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });

export default function BurnsPage() {
  const [d, setD] = useState<BurnLedger | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fetchLedger = () => fetch("/api/burns").then((r) => r.json()).then((j) => { if (j.error) setErr(j.error); else { setErr(null); setD(j); } }).catch((e) => setErr(String(e))).finally(() => setLoading(false));
  const load = () => { setLoading(true); fetchLedger(); };
  useEffect(() => { fetchLedger(); }, []);
  const pct = d ? (d.totalBurned / d.initialSupply) * 100 : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead kicker="Buyback & burn" title={`The $${TOKEN_SYMBOL} Burn Ledger`}
        sub={`${BUYBACK_SHARE}% of what Sundial earns buys $${TOKEN_SYMBOL} back from the market and burns it forever. Every burn is on-chain, so you don't have to trust us: check each one below.`}
        right={<button className="btn btn-sm" onClick={load} disabled={loading}>{loading ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh</button>} />

      {err && <div className="card-soft p-4 text-sm text-ink-2">Couldn&apos;t read the chain right now ({err}). Try refresh in a moment.</div>}
      {!d && !err && <div className="flex justify-center p-16"><Spinner size={22} /></div>}

      {d && <>
        <section className="card overflow-hidden p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="kicker flex items-center gap-1.5"><Flame size={13} className="text-clay" /> Burned forever</div>
              <div className="stat-num mt-1 text-4xl md:text-5xl">{big(d.totalBurned)}</div>
              <div className="mt-1 text-sm text-ink-3">${TOKEN_SYMBOL} out of {big(d.initialSupply)} · {pct.toFixed(2)}% of the supply</div>
            </div>
            <div className="text-right">
              <div className="kicker">Supply now</div>
              <div className="stat-num mt-1 text-2xl">{big(d.currentSupply)}</div>
            </div>
          </div>
          <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-paper-2">
            <div className="h-full rounded-full bg-gradient-to-r from-[#e8a33a] to-[#c0522b]" style={{ width: `${Math.max(1.5, Math.min(100, pct))}%` }} />
          </div>
        </section>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Buybacks" value={d.buybacks} sub="since launch" />
          <Stat label="SOL spent buying back" value={`${fmtNum(d.buybackSol, 3)} SOL`} />
          <Stat label="Burned by buybacks" value={big(d.buybackBurned)} sub={`$${TOKEN_SYMBOL}`} />
          <Stat label="Revenue to burns" value={`${BUYBACK_SHARE}%`} sub="of fees & product revenue" />
        </div>

        <section className="card mt-4 p-5">
          <div className="display text-lg">How it works</div>
          <ol className="mt-3 grid gap-3 text-sm text-ink-2 md:grid-cols-3">
            <li className="card-soft p-4"><b className="text-ink">1 · Sundial earns.</b> Trading fees on ${TOKEN_SYMBOL} and product revenue (Rays, service fees) land in the buyback wallet.</li>
            <li className="card-soft p-4"><b className="text-ink">2 · It buys back.</b> {BUYBACK_SHARE}% of it buys ${TOKEN_SYMBOL} on the open market through Jupiter.</li>
            <li className="card-soft p-4"><b className="text-ink">3 · It burns.</b> In the <i>same transaction</i>, the tokens are burned. Supply only goes down.</li>
          </ol>
          <div className="mt-3 text-xs text-ink-3">
            Buyback wallet: <a className="underline hover:text-clay" href={EXPLORER_ACCOUNT(d.wallet)} target="_blank" rel="noreferrer">{short(d.wallet, 6)}</a> · Token: <a className="underline hover:text-clay" href={EXPLORER_ACCOUNT(d.mint)} target="_blank" rel="noreferrer">{short(d.mint, 6)}</a>
          </div>
        </section>

        <section className="card mt-4 p-5">
          <div className="display text-lg">Every burn</div>
          {d.entries.length === 0 ? <div className="mt-3 text-sm text-ink-3">No burns yet.</div> :
            <div className="mt-3 divide-y divide-line">
              {d.entries.map((e) => (
                <a key={e.signature} href={EXPLORER(e.signature)} target="_blank" rel="noreferrer" className="flex flex-wrap items-center gap-3 py-3 text-sm hover:bg-paper-2">
                  <span className={`tag ${e.kind === "buyback" ? "!bg-sun-soft" : ""}`}><Flame size={12} /> {e.kind === "buyback" ? "Buyback & burn" : "Burn"}</span>
                  <span className="stat-num">{big(e.tokensBurned)} ${TOKEN_SYMBOL}</span>
                  {e.solSpent != null && <span className="text-ink-3">for {fmtNum(e.solSpent, 4)} SOL</span>}
                  <span className="ml-auto flex items-center gap-1.5 text-xs text-ink-3">{e.timestamp ? fmtDate(e.timestamp * 1000) : ""} <ExternalLink size={11} /></span>
                </a>
              ))}
            </div>}
          <div className="mt-3 text-xs text-ink-3">Read live from Solana · updated {new Date(d.updatedAt).toLocaleTimeString()}</div>
        </section>
      </>}
    </div>
  );
}
