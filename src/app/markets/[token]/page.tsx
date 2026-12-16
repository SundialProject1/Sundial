"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ExternalLink, MessageCircle, Repeat, Copy, ArrowLeft } from "lucide-react";
import { callTool } from "@/lib/useApi";
import type { Token } from "@/lib/market";
import { fmtNum, fmtUsd, short } from "@/lib/format";
import { Change, Spinner, TokenIcon, Stat } from "@/components/ui";
import { EXPLORER_TOKEN, NATIVE } from "@/lib/constants";

type Report = { token: Token; flags: string[]; ageDays: number | null; audit: { mintAuthority: string | null; freezeAuthority: string | null; topHoldersPct: number | null; organicScore: number | null; organicLabel: string | null; token2022: boolean; website: string | null; twitter: string | null; dev: string | null } | null };

export default function TokenPage() {
  const { token } = useParams<{ token: string }>();
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    callTool<Report>("token_report", { token }).then((res) => (res.isError ? setErr(res.text) : setR(res.data ?? null)));
  }, [token]);
  if (err) return <div className="mx-auto max-w-4xl px-4 py-16 text-center text-bad">{err}</div>;
  if (!r) return <div className="flex justify-center py-24"><Spinner size={28} /></div>;
  const t = r.token;
  const native = t.id === NATIVE;
  const verdict = native || r.flags.length === 0 ? { t: native ? "Native coin" : "Looks established", c: "border-ok/25 bg-ok/8 text-ok" } : r.flags.length <= 2 ? { t: "Speculative", c: "border-[#d99a1b]/30 bg-[#d99a1b]/10 text-[#9a6a07]" } : { t: "High risk", c: "border-bad/25 bg-bad/8 text-bad" };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <Link href="/markets" className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink"><ArrowLeft size={14} /> Markets</Link>
      <div className="card mt-4 flex flex-wrap items-center gap-5 p-6">
        <TokenIcon src={t.icon} symbol={t.symbol} size={60} />
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold">{t.name} <span className="text-ink-3">{t.symbol}</span></h1>
          {!native && <button className="mono mt-1 flex items-center gap-1 text-sm text-ink-2 hover:text-ink" onClick={() => navigator.clipboard.writeText(t.id)}>{short(t.id, 8)} <Copy size={13} /></button>}
        </div>
        <div className="ml-auto text-right">
          <div className="stat-num text-3xl">{t.usdPrice != null ? fmtUsd(t.usdPrice) : "No price"}</div>
          {t.change24h != null && <><Change v={t.change24h} /> <span className="text-xs text-ink-3">24h</span></>}
        </div>
      </div>

      <div className={`mt-4 flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${verdict.c}`}>
        <span className="display text-lg">{verdict.t}</span>
        <span className="text-sm text-ink-2">{native ? "SOL pays for fees and rent on Solana and is staked to secure the network." : r.flags.length ? r.flags.join(" · ") : "Verified, authorities renounced, has liquidity, widely held, and not brand new."}</span>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Market cap" value={fmtUsd(t.mcap, { compact: true })} />
        <Stat label="Liquidity" value={fmtUsd(t.liquidity, { compact: true })} />
        <Stat label="24h volume" value={fmtUsd(t.volume24h, { compact: true })} />
        <Stat label="Holders" value={t.holderCount ? fmtNum(t.holderCount, 0) : "—"} />
        <Stat label="Supply" value={t.totalSupply != null ? fmtNum(t.totalSupply) : "—"} />
        <Stat label="Age" value={r.ageDays != null ? `${r.ageDays} days` : "—"} />
        <Stat label="Mint authority" value={native ? "—" : r.audit ? (r.audit.mintAuthority ? "Active" : "Renounced") : "—"} sub={r.audit?.mintAuthority ? short(r.audit.mintAuthority, 4) : undefined} />
        <Stat label="Freeze authority" value={native ? "—" : r.audit ? (r.audit.freezeAuthority ? "Active" : "Renounced") : "—"} />
        <Stat label="Top holders" value={r.audit?.topHoldersPct != null ? `${r.audit.topHoldersPct.toFixed(1)}%` : "—"} sub="share of supply" />
        <Stat label="Organic activity" value={r.audit?.organicLabel ?? "—"} sub={r.audit?.organicScore != null ? `score ${r.audit.organicScore.toFixed(0)}/100` : undefined} />
        <Stat label="Program" value={native ? "Native" : r.audit?.token2022 ? "Token-2022" : "SPL Token"} />
        <Stat label="Decimals" value={t.decimals} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2.5">
        <Link href={`/swap?out=${t.id}`} className="btn btn-clay"><Repeat size={16} /> Buy {t.symbol}</Link>
        <Link href={`/swap?in=${t.id}`} className="btn"><Repeat size={16} /> Sell {t.symbol}</Link>
        <Link href={`/app?agent=compass&q=${encodeURIComponent(`Give me your read on ${t.symbol} (${t.id})`)}`} className="btn"><MessageCircle size={16} /> Ask Compass</Link>
        {r.audit?.website && <a href={r.audit.website} target="_blank" rel="noreferrer" className="btn btn-ghost">Website <ExternalLink size={14} /></a>}
        <a href={EXPLORER_TOKEN(t.id)} target="_blank" rel="noreferrer" className="btn btn-ghost">Solscan <ExternalLink size={14} /></a>
      </div>
    </div>
  );
}
