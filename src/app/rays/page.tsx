"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Sparkles } from "lucide-react";
import { useWallet, errorText } from "@/lib/wallet";
import { RAY_MIN_TOPUP, RAY_PER_MESSAGE, RAY_WELCOME_GRANT, EXPLORER } from "@/lib/constants";
import { useRays, authHeaders, raysChanged } from "@/lib/useRays";
import { fmtDate } from "@/lib/format";
import { PageHead, Segmented, Spinner } from "@/components/ui";

export default function RaysPage() {
  const { address, openModal, sendTx } = useWallet();
  const { status, signIn } = useRays();
  const [amount, setAmount] = useState(RAY_MIN_TOPUP);
  const [payWith, setPayWith] = useState<"USDC" | "SOL">("USDC");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  const [now] = useState(() => Date.now());

  const me = status?.enforced && status.signedIn ? status : null;
  const usageByDay = useMemo(() => {
    const days: Record<string, number> = {};
    for (let i = 13; i >= 0; i--) days[new Date(now - i * 86400000).toISOString().slice(5, 10)] = 0;
    for (const u of me?.usage ?? []) { const k = new Date(u.ts).toISOString().slice(5, 10); if (k in days) days[k] += Math.abs(u.rays); }
    return Object.entries(days).map(([d, v]) => ({ d, v: +v.toFixed(3) }));
  }, [me?.usage, now]);

  async function doSignIn() {
    if (!address) { openModal(); return; }
    setBusy("signin"); setMsg(null);
    try { await signIn(); } catch (e) { setMsg({ ok: false, t: errorText(e) }); } finally { setBusy(null); }
  }

  async function topUp() {
    if (!address) { openModal(); return; }
    setBusy("pay"); setMsg(null);
    try {
      const r = await fetch("/api/topup", { method: "POST", headers: { "content-type": "application/json", ...authHeaders(address) }, body: JSON.stringify({ wallet: address, rays: amount, payWith }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      const hash = await sendTx(j.step);
      setBusy("verify");
      // The server checks the payment on-chain before adding Rays.
      let last = "";
      for (let i = 0; i < 4; i++) {
        const c = await fetch("/api/rays", { method: "POST", headers: { "content-type": "application/json", ...authHeaders(address) }, body: JSON.stringify({ quoteId: j.quoteId, signature: hash }) });
        const cj = await c.json();
        if (c.ok) { setMsg({ ok: true, t: `Added ${cj.rays} Rays.`, hash }); raysChanged(); return; }
        last = cj.error; if (!/find that payment/i.test(last)) break;
        await new Promise((res) => setTimeout(res, 4000));
      }
      setMsg({ ok: false, t: `Paid, but couldn't confirm yet: ${last} Keep this receipt and contact @SundialSol if Rays don't appear.`, hash });
    } catch (e) { setMsg({ ok: false, t: errorText(e) }); } finally { setBusy(null); }
  }

  if (status && !status.enforced) return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <PageHead kicker="Fuel for your agents" title="Rays" sub="Chatting with Sundial is free right now. Rays will power agent messages once paid plans switch on." />
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <PageHead kicker="Fuel for your agents" title="Rays" sub={`One Ray is $1 and covers about ${Math.round(1 / RAY_PER_MESSAGE)} messages. Every wallet with a little SOL gets ${RAY_WELCOME_GRANT} free Rays when it signs in.`} />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <div className="card p-6">
          <div className="kicker">Balance</div>
          {!status ? <div className="mt-3"><Spinner /></div> : me ? <>
            <div className="stat-num mt-1 flex items-center gap-3 text-6xl"><Sparkles className="text-clay" size={38} /> {me.balance.toFixed(2)}</div>
            <p className="mt-1 text-sm text-ink-2">≈ {Math.floor(me.balance / RAY_PER_MESSAGE).toLocaleString()} messages left{me.welcomed ? ` · ${RAY_WELCOME_GRANT} welcome Rays added!` : ""}</p>
          </> : <>
            <p className="mt-2 text-sm text-ink-2">{status.enforced && !status.signedIn ? `Without signing in you get ${status.guestFreeDaily} free messages a day (${Math.max(0, status.guestFreeDaily - status.guestUsedToday)} left today). ` : ""}Sign in with your wallet to get ${RAY_WELCOME_GRANT} free Rays and keep your balance with you. Signing is free and can&apos;t move funds.</p>
            <button className="btn btn-sun mt-4 w-full" onClick={doSignIn} disabled={!!busy}>{busy === "signin" ? <><Spinner /> Check your wallet…</> : address ? "Sign in with wallet" : "Connect wallet"}</button>
          </>}
          {me && <>
            <div className="rule my-5" />
            <div className="display text-lg">Top up</div>
            <div className="mt-3 flex flex-wrap gap-2">{[10, 25, 50, 100].map((n) => <button key={n} onClick={() => setAmount(n)} className={`btn btn-sm ${amount === n ? "btn-sun" : ""}`}>{n} Rays</button>)}</div>
            <div className="mt-3 flex items-center gap-3"><span className="text-sm text-ink-2">Pay with</span><Segmented value={payWith} onChange={setPayWith} options={[{ value: "USDC", label: "USDC" }, { value: "SOL", label: "SOL" }]} /></div>
            <button className="btn btn-clay mt-4 w-full" onClick={topUp} disabled={!!busy || amount < RAY_MIN_TOPUP}>{busy === "pay" ? <><Spinner /> Confirm in wallet…</> : busy === "verify" ? <><Spinner /> Verifying payment on-chain…</> : `Buy ${amount} Rays for $${amount}`}</button>
            <p className="mt-3 text-xs text-ink-3">Minimum {RAY_MIN_TOPUP} Rays. Rays are added once the payment is confirmed on-chain. Purchases are non-refundable.</p>
          </>}
          {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.t} {msg.hash && <a className="underline" href={EXPLORER(msg.hash)} target="_blank" rel="noreferrer">receipt</a>}</p>}
        </div>
        {me && <div className="space-y-5">
          <div className="card p-5">
            <div className="display text-lg">Usage, last 14 days</div>
            <div className="mt-3 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={usageByDay}><XAxis dataKey="d" tick={{ fontSize: 11, fill: "var(--ink-3)" }} axisLine={false} tickLine={false} /><Tooltip formatter={(v) => `${v} Rays`} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, boxShadow: "var(--shadow)" }} cursor={{ fill: "var(--paper-2)" }} /><Bar dataKey="v" fill="var(--clay)" radius={[6, 6, 0, 0]} /></BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card overflow-hidden">
            <div className="border-b border-line-soft px-5 py-3 display text-lg">Added Rays</div>
            <table className="w-full text-sm">
              <thead className="text-left"><tr className="kicker"><th className="p-3">Source</th><th className="p-3 text-right">Rays</th><th className="p-3 text-right">Date</th></tr></thead>
              <tbody>
                {me.purchases.length === 0 && <tr><td className="p-3 text-ink-3" colSpan={3}>Nothing yet.</td></tr>}
                {me.purchases.map((p, i) => (
                  <tr key={i} className="border-t border-line-soft"><td className="p-3">{p.note}{p.paid ? ` · ${p.paid}` : ""} {p.hash && <a className="underline" href={EXPLORER(p.hash)} target="_blank" rel="noreferrer">receipt</a>}</td><td className="mono p-3 text-right">+{p.rays}</td><td className="p-3 text-right">{fmtDate(p.ts)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>}
      </div>
    </div>
  );
}
