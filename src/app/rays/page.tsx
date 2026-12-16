"use client";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Sparkles } from "lucide-react";
import { useStore, ownerKey } from "@/lib/store";
import { useWallet, errorText } from "@/lib/wallet";
import { RAY_MIN_TOPUP, RAY_PER_MESSAGE, RAY_EXPIRY_DAYS, TREASURY, EXPLORER } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { PageHead, Segmented, Spinner, useMounted } from "@/components/ui";

export default function RaysPage() {
  const mounted = useMounted();
  const { address, openModal, sendTx } = useWallet();
  const owner = ownerKey(address);
  const acct = useStore((s) => s.rays[owner]);
  const ensure = useStore((s) => s.ensureRays);
  const addRays = useStore((s) => s.addRays);
  const [amount, setAmount] = useState(RAY_MIN_TOPUP);
  const [payWith, setPayWith] = useState<"USDC" | "SOL">("USDC");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  useEffect(() => { ensure(owner); }, [owner, ensure]);

  const now = Date.now();
  const balance = acct ? acct.lots.filter((l) => l.expiresAt > now).reduce((s, l) => s + l.remaining, 0) : 0;
  const usageByDay = useMemo(() => {
    const days: Record<string, number> = {};
    for (let i = 13; i >= 0; i--) days[new Date(now - i * 86400000).toISOString().slice(5, 10)] = 0;
    for (const u of acct?.usage ?? []) { const k = new Date(u.ts).toISOString().slice(5, 10); if (k in days) days[k] += u.cost; }
    return Object.entries(days).map(([d, v]) => ({ d, v: +v.toFixed(3) }));
  }, [acct?.usage, now]);

  async function topUp() {
    if (!address) { openModal(); return; }
    if (!TREASURY) { setMsg({ ok: false, t: "Top-ups aren't switched on for this deployment yet. Chatting is free for now." }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/topup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: address, rays: amount, payWith }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      const hash = await sendTx(j.step);
      const paid = j.paid as string;
      addRays(owner, { amount, purchasedAt: Date.now(), source: "topup", hash, paid });
      setMsg({ ok: true, t: `Added ${amount} Rays.`, hash });
    } catch (e) { setMsg({ ok: false, t: errorText(e) }); } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <PageHead kicker="Fuel for your agents" title="Rays" sub={`One Ray is $1 and covers about ${Math.round(1 / RAY_PER_MESSAGE)} messages. Rays last ${RAY_EXPIRY_DAYS} days and the soonest-expiring are used first.`} />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <div className="card p-6">
          <div className="kicker">Balance</div>
          <div className="stat-num mt-1 flex items-center gap-3 text-6xl"><Sparkles className="text-clay" size={38} /> {mounted ? balance.toFixed(2) : "—"}</div>
          <p className="mt-1 text-sm text-ink-2">≈ {mounted ? Math.floor(balance / RAY_PER_MESSAGE).toLocaleString() : "—"} messages left{!address && " · guest balance. Connect to keep Rays with your wallet."}</p>
          <div className="rule my-5" />
          <div className="display text-lg">Top up</div>
          <div className="mt-3 flex flex-wrap gap-2">{[10, 25, 50, 100].map((n) => <button key={n} onClick={() => setAmount(n)} className={`btn btn-sm ${amount === n ? "btn-sun" : ""}`}>{n} Rays</button>)}</div>
          <div className="mt-3 flex items-center gap-3"><span className="text-sm text-ink-2">Pay with</span><Segmented value={payWith} onChange={setPayWith} options={[{ value: "USDC", label: "USDC" }, { value: "SOL", label: "SOL" }]} /></div>
          <button className="btn btn-clay mt-4 w-full" onClick={topUp} disabled={busy || amount < RAY_MIN_TOPUP}>{busy ? <><Spinner /> Confirm in wallet…</> : `Buy ${amount} Rays for $${amount}`}</button>
          {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.t} {msg.hash && <a className="underline" href={EXPLORER(msg.hash)} target="_blank" rel="noreferrer">receipt</a>}</p>}
          <p className="mt-3 text-xs text-ink-3">Minimum {RAY_MIN_TOPUP} Rays. Purchases are non-refundable.</p>
        </div>
        <div className="space-y-5">
          <div className="card p-5">
            <div className="display text-lg">Usage, last 14 days</div>
            <div className="mt-3 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={usageByDay}><XAxis dataKey="d" tick={{ fontSize: 11, fill: "var(--ink-3)" }} axisLine={false} tickLine={false} /><Tooltip formatter={(v) => `${v} Rays`} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, boxShadow: "var(--shadow)" }} cursor={{ fill: "var(--paper-2)" }} /><Bar dataKey="v" fill="var(--clay)" radius={[6, 6, 0, 0]} /></BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card overflow-hidden">
            <div className="border-b border-line-soft px-5 py-3 display text-lg">Ray lots</div>
            <table className="w-full text-sm">
              <thead className="text-left"><tr className="kicker"><th className="p-3">Source</th><th className="p-3 text-right">Left</th><th className="p-3 text-right">Expires</th></tr></thead>
              <tbody>
                {mounted && acct?.lots.slice().reverse().map((l) => (
                  <tr key={l.id} className="border-t border-line-soft"><td className="p-3">{l.source === "welcome" ? "Welcome gift" : `Top-up · ${l.paid}`}</td><td className="mono p-3 text-right">{l.remaining.toFixed(2)} / {l.amount}</td><td className={`p-3 text-right ${l.expiresAt < now ? "text-bad" : ""}`}>{fmtDate(l.expiresAt)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
