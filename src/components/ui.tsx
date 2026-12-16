"use client";
import { useEffect, useState } from "react";
import { fmtPct } from "@/lib/format";

export function Change({ v, className = "" }: { v?: number | null; className?: string }) {
  if (v == null || !isFinite(v)) return <span className={`text-ink-3 ${className}`}>—</span>;
  return <span className={`mono font-semibold ${v >= 0 ? "text-ok" : "text-bad"} ${className}`}>{v >= 0 ? "▲" : "▼"} {fmtPct(v).replace("+", "")}</span>;
}

export function TokenIcon({ src, symbol, size = 32 }: { src?: string; symbol: string; size?: number }) {
  const [err, setErr] = useState(false);
  if (!src || err) {
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-gradient-to-br from-sun-soft to-sun font-bold text-clay-deep" style={{ width: size, height: size, fontSize: size * 0.36 }}>
        {symbol.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={symbol} width={size} height={size} onError={() => setErr(true)} className="shrink-0 rounded-full border border-line bg-card object-cover" style={{ width: size, height: size }} />;
}

export function PageHead({ kicker, title, sub, right }: { kicker?: string; title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {kicker && <div className="sticker mb-3">{kicker}</div>}
        <h1 className="text-3xl font-semibold md:text-4xl">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-[15px] text-ink-2">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <span className="inline-block animate-spin rounded-full border-2 border-line-strong border-t-clay" style={{ width: size, height: size }} />;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card-soft flex flex-col items-center gap-2 p-10 text-center">
      <div className="display text-xl">{title}</div>
      <div className="text-ink-2">{children}</div>
    </div>
  );
}

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-paper-2 p-1">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={`rounded-lg px-3 py-1 text-sm font-semibold transition ${value === o.value ? "bg-card text-ink shadow-[var(--shadow-sm)]" : "text-ink-3 hover:text-ink"}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card-soft p-4">
      <div className="kicker">{label}</div>
      <div className="stat-num mt-1.5 text-lg">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-3">{sub}</div>}
    </div>
  );
}
