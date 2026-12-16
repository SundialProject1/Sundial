"use client";
import { useApi } from "@/lib/useApi";
import type { Token } from "@/lib/market";
import { fmtUsd, fmtNum } from "@/lib/format";
import { Change, TokenIcon } from "./ui";
import Link from "next/link";

export default function LivePrices() {
  const { data } = useApi<Token[]>("/api/market?list=top&sort=top", [], 60000);
  const items = (data ?? []).slice(0, 14);
  if (!items.length) return <div className="h-[54px] border-y border-line bg-card/60" />;
  const loop = items.length < 6 ? [...items, ...items, ...items, ...items] : [...items, ...items];
  return (
    <div className="overflow-hidden border-y border-line bg-card/70 py-3 backdrop-blur">
      <div className="flex w-max gap-10 px-4" style={{ animation: "marquee 45s linear infinite" }}>
        {loop.map((t, i) => (
          <Link key={i} href={`/markets/${t.id}`} className="flex items-center gap-2 whitespace-nowrap text-sm">
            <TokenIcon src={t.icon} symbol={t.symbol} size={22} />
            <span className="font-semibold">{t.symbol}</span>
            {t.usdPrice != null ? <span className="mono text-ink-2">{fmtUsd(t.usdPrice)}</span> : t.holderCount ? <span className="mono text-ink-3">{fmtNum(t.holderCount, 0)} holders</span> : null}
            {t.change24h != null && <Change v={t.change24h} className="text-xs" />}
          </Link>
        ))}
      </div>
      <style>{`@keyframes marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
    </div>
  );
}
