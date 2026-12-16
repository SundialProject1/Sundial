"use client";
import { useEffect, useState } from "react";
import { ChevronDown, X, Search } from "lucide-react";
import type { Token } from "@/lib/market";
import { fmtUsd, short } from "@/lib/format";
import { TokenIcon, Spinner } from "./ui";
import { NATIVE } from "@/lib/constants";

const QUICK = ["SOL", "USDC", "USDT", "JUP", "BONK", "JitoSOL"];

export default function TokenPicker({ token, onPick }: { token: Token | null; onPick: (t: Token) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Token[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(async () => {
      setLoading(true);
      const r = await fetch(`/api/market?list=search&q=${encodeURIComponent(q)}`).catch(() => null);
      if (r?.ok) setRes(((await r.json()) as Token[]).slice(0, 25));
      setLoading(false);
    }, 250);
    return () => clearTimeout(id);
  }, [q, open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-card py-1 pl-1 pr-3 font-semibold shadow-[var(--shadow-sm)] hover:border-line-strong">
        {token ? <TokenIcon src={token.icon} symbol={token.symbol} size={28} /> : <span className="h-7 w-7 rounded-full bg-paper-3" />}
        {token?.symbol ?? "Select"} <ChevronDown size={15} className="text-ink-3" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/25 p-4 backdrop-blur-sm sm:items-center" onClick={() => setOpen(false)}>
          <div className="card w-full max-w-md p-4 shadow-[var(--shadow-lg)] rise" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><span className="display text-lg">Select a token</span><button className="btn btn-ghost btn-sm !p-2" onClick={() => setOpen(false)}><X size={16} /></button></div>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input autoFocus className="input !pl-9" placeholder="Name, symbol, or mint address" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">{QUICK.map((s) => <button key={s} className="tag hover:border-clay hover:bg-sun-soft" onClick={() => setQ(s)}>{s}</button>)}</div>
            <div className="scrollbar-thin mt-3 max-h-80 overflow-y-auto">
              {loading && !res.length && <div className="flex justify-center p-6"><Spinner /></div>}
              {!loading && !res.length && <p className="p-6 text-center text-sm text-ink-3">No tokens found. Paste a mint address to load any SPL token.</p>}
              {res.map((t) => (
                <button key={t.id} onClick={() => { onPick(t); setOpen(false); setQ(""); }} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-paper-2">
                  <TokenIcon src={t.icon} symbol={t.symbol} />
                  <span className="min-w-0 flex-1"><span className="font-semibold">{t.symbol}</span> {t.isListed && <span className="text-xs text-clay" title="Verified">✓</span>}<span className="block truncate text-xs text-ink-3">{t.name} · {t.id === NATIVE ? "native" : short(t.id, 4)}</span></span>
                  <span className="mono text-sm text-ink-2">{t.usdPrice != null ? fmtUsd(t.usdPrice) : ""}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
