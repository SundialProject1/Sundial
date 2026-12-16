"use client";
import Link from "next/link";
import { useState } from "react";
import { Search, MessageCircle } from "lucide-react";
import { useApi } from "@/lib/useApi";
import type { Token } from "@/lib/market";
import { fmtNum, fmtUsd, short } from "@/lib/format";
import { Change, PageHead, Segmented, Spinner, TokenIcon } from "@/components/ui";
import { CHAIN_NAME, NATIVE } from "@/lib/constants";

type Sort = "top" | "volume" | "trending";

export default function Markets() {
  const [sort, setSort] = useState<Sort>("top");
  const [q, setQ] = useState("");
  const [submitted, setSubmitted] = useState("");
  const url = submitted ? `/api/market?list=search&q=${encodeURIComponent(submitted)}` : `/api/market?list=top&sort=${sort}`;
  const { data, loading, error } = useApi<Token[]>(url, [], 60000);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
      <PageHead kicker="Live from Jupiter" title="Markets" sub={`Tokens on ${CHAIN_NAME}. Tap any token for a full report, or hand it to Compass to dig in.`} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented value={sort} onChange={(v) => { setSort(v); setSubmitted(""); }} options={[{ value: "top", label: "Top today" }, { value: "volume", label: "Most traded" }, { value: "trending", label: "Trending" }]} />
        <form className="ml-auto flex w-full gap-2 sm:w-auto" onSubmit={(e) => { e.preventDefault(); setSubmitted(q.trim()); }}>
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="input !pl-9" placeholder="Name, symbol, or mint address" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button className="btn btn-clay">Search</button>
        </form>
      </div>
      {submitted && <p className="mb-3 text-sm text-ink-2">Results for “{submitted}” · <button className="font-semibold text-clay" onClick={() => { setSubmitted(""); setQ(""); }}>clear</button></p>}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line bg-paper/70 text-left">
              <tr className="kicker"><th className="p-3.5 font-semibold">#</th><th className="p-3.5 font-semibold">Token</th><th className="p-3.5 text-right font-semibold">Price</th><th className="p-3.5 text-right font-semibold">24h</th><th className="p-3.5 text-right font-semibold">Market cap</th><th className="p-3.5 text-right font-semibold">Holders</th><th className="p-3.5 text-right font-semibold">Liquidity</th><th className="p-3.5"></th></tr>
            </thead>
            <tbody>
              {loading && !data && <tr><td colSpan={8} className="p-12 text-center"><Spinner size={24} /></td></tr>}
              {error && <tr><td colSpan={8} className="p-6 text-center text-bad">{error}</td></tr>}
              {data?.map((t, i) => (
                <tr key={t.id} className="border-b border-line-soft last:border-0 hover:bg-paper/60">
                  <td className="mono p-3.5 text-ink-3">{i + 1}</td>
                  <td className="p-3.5">
                    <Link href={`/markets/${t.id}`} className="flex items-center gap-3">
                      <TokenIcon src={t.icon} symbol={t.symbol} />
                      <span><span className="font-semibold">{t.symbol}</span> {t.isListed && <span className="text-xs text-clay" title="Verified">✓</span>}<span className="block max-w-[240px] truncate text-xs text-ink-3">{t.name} · {t.id === NATIVE ? "native" : short(t.id, 4)}</span></span>
                    </Link>
                  </td>
                  <td className="mono p-3.5 text-right">{t.usdPrice != null ? fmtUsd(t.usdPrice) : <span className="text-ink-3">—</span>}</td>
                  <td className="p-3.5 text-right"><Change v={t.change24h} /></td>
                  <td className="mono p-3.5 text-right">{fmtUsd(t.mcap, { compact: true })}</td>
                  <td className="mono p-3.5 text-right">{t.holderCount ? fmtNum(t.holderCount, 0) : "—"}</td>
                  <td className="mono p-3.5 text-right">{fmtUsd(t.liquidity, { compact: true })}</td>
                  <td className="p-3.5 text-right"><span className="flex justify-end gap-1.5"><Link href={`/swap?out=${t.id}`} className="btn btn-sm">Buy</Link><Link href={`/app?agent=compass&q=${encodeURIComponent("Report on " + t.id)}`} className="btn btn-sm btn-ghost" title="Ask Compass"><MessageCircle size={15} /></Link></span></td>
                </tr>
              ))}
              {data && data.length === 0 && <tr><td colSpan={8} className="p-10 text-center text-ink-3">Nothing found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
