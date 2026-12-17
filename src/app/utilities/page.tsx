"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Gauge, ExternalLink, Calculator, Fingerprint, ShieldCheck, Binary, KeyRound, Search, RefreshCw, Copy, Check, Recycle, GraduationCap, AlertTriangle, CheckCircle2 } from "lucide-react";
import { PublicKey, VersionedTransaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import bs58 from "bs58";
import { callTool } from "@/lib/useApi";
import { useWallet, errorText } from "@/lib/wallet";
import { CHAIN_NAME, EXPLORER_BASE, FAUCET_URL, EXPLORER, NETWORK, isBase58Address } from "@/lib/constants";
import { programLabel } from "@/lib/programs";
import { fmtUsd, fmtNum, short } from "@/lib/format";
import { PageHead, Spinner, Stat } from "@/components/ui";
import type { Portfolio } from "@/lib/chain";

function Tool({ id, icon, title, sub, children }: { id: string; icon: React.ReactNode; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-20 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sun-soft text-clay">{icon}</span>
        <div><div className="display text-lg leading-tight">{title}</div><div className="text-sm text-ink-3">{sub}</div></div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [c, setC] = useState(false);
  return <button className="text-ink-3 hover:text-clay" onClick={() => { navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 1000); }} aria-label="Copy">{c ? <Check size={13} /> : <Copy size={13} />}</button>;
}

const validKey = (a: string) => { if (!isBase58Address(a)) return null; try { return new PublicKey(a); } catch { return null; } };

type Net = { slot: number; epoch: number | null; epochPct: number | null; tps: number | null; nonVoteTps: number | null; priorityMicroLamports: number; transferCost: number; swapCost: number; solUsd: number | null; latencyMs: number; rpc: string; version: string | null };

function Network() {
  const [g, setG] = useState<Net | null>(null);
  const [loading, setLoading] = useState(false);
  const load = () => { setLoading(true); callTool<Net>("network_info", {}).then((r) => { setG(r.data ?? null); setLoading(false); }); };
  useEffect(() => { const first = setTimeout(load, 0); const id = setInterval(load, 15000); return () => { clearTimeout(first); clearInterval(id); }; }, []);
  const usd = (n?: number) => (g?.solUsd && n != null ? fmtUsd(n * g.solUsd) : "—");
  return (
    <Tool id="network" icon={<Gauge size={18} />} title={`${CHAIN_NAME} network`} sub={`${NETWORK} · refreshes every 15s`}>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Stat label="Slot" value={g ? g.slot.toLocaleString() : "…"} sub={g?.epoch != null ? `epoch ${g.epoch} · ${g.epochPct?.toFixed(0)}%` : undefined} />
        <Stat label="Throughput" value={g?.tps ? `${fmtNum(g.tps, 0)} TPS` : "…"} sub={g?.nonVoteTps ? `${fmtNum(g.nonVoteTps, 0)} non-vote` : undefined} />
        <Stat label="Transfer cost" value={usd(g?.transferCost)} sub={g ? `${g.transferCost.toPrecision(2)} SOL` : undefined} />
        <Stat label="Swap cost" value={usd(g?.swapCost)} sub={g ? `${g.swapCost.toPrecision(2)} SOL` : undefined} />
        <Stat label="SOL price" value={g?.solUsd ? fmtUsd(g.solUsd) : "—"} />
        <Stat label="Priority fee" value={g ? `${fmtNum(g.priorityMicroLamports, 0)}` : "…"} sub="µ-lamports / CU (median)" />
        <Stat label="RPC latency" value={g ? `${g.latencyMs} ms` : "…"} sub={g?.rpc} />
        <Stat label="Validator version" value={g?.version ?? "—"} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {FAUCET_URL && <a href={FAUCET_URL} target="_blank" rel="noreferrer" className="btn btn-sm btn-sun">Devnet faucet <ExternalLink size={12} /></a>}
        <a href={EXPLORER_BASE} target="_blank" rel="noreferrer" className="btn btn-sm">Solscan <ExternalLink size={12} /></a>
        <a href="https://status.solana.com" target="_blank" rel="noreferrer" className="btn btn-sm">Status page <ExternalLink size={12} /></a>
        <button className="btn btn-sm btn-ghost" onClick={load} disabled={loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /></button>
      </div>
      <div className="mono mt-4 grid gap-1 rounded-xl bg-paper-2 p-3 text-xs text-ink-2">
        {[["Cluster", NETWORK === "mainnet" ? "mainnet-beta" : "devnet"], ["Currency", "SOL (9 decimals, 1 SOL = 10⁹ lamports)"], ["Base fee", "5000 lamports per signature"], ["Explorer", EXPLORER_BASE]].map(([k, v]) => <div key={k} className="flex items-center gap-2"><span className="w-20 text-ink-3">{k}</span><span className="truncate">{v}</span><CopyBtn text={v} /></div>)}
      </div>
    </Tool>
  );
}

function Units() {
  const [val, setVal] = useState("1");
  const [unit, setUnit] = useState<"units" | "lamports">("units");
  const [dec, setDec] = useState(9);
  const raw = useMemo(() => {
    try {
      if (unit === "lamports") return BigInt(val || "0");
      const [i, f = ""] = (val || "0").split(".");
      if (!/^\d*$/.test(i) || !/^\d*$/.test(f)) return null;
      return BigInt((i || "0") + (f + "0".repeat(dec)).slice(0, dec));
    } catch { return null; }
  }, [val, unit, dec]);
  const human = (r: bigint, d: number) => { const s = r.toString().padStart(d + 1, "0"); const out = d ? `${s.slice(0, -d)}.${s.slice(-d)}` : s; return out.includes(".") ? out.replace(/\.?0+$/, "") : out; };
  const rows: [string, string][] = raw == null ? [] : [[dec === 9 ? "Lamports" : "Base units", raw.toString()], [dec === 9 ? "SOL" : `Token (${dec} dec)`, human(raw, dec)], ["Hex", "0x" + raw.toString(16)]];
  return (
    <Tool id="units" icon={<Calculator size={18} />} title="Unit converter" sub="lamports ⇄ SOL, or any token's decimals">
      <div className="flex gap-2">
        <input className="input mono" value={val} onChange={(e) => setVal(e.target.value.trim())} />
        <select className="input !w-32" value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}><option value="units">{dec === 9 ? "SOL" : "tokens"}</option><option value="lamports">{dec === 9 ? "lamports" : "base units"}</option></select>
        <input className="input mono !w-20" type="number" min={0} max={18} value={dec} onChange={(e) => setDec(Math.max(0, Math.min(18, Number(e.target.value) || 0)))} title="Decimals" />
      </div>
      {raw == null ? <p className="mt-3 text-sm text-bad">Not a valid number.</p> : (
        <div className="mt-3 space-y-1.5">{rows.map(([k, v]) => <div key={k} className="flex items-center gap-3 rounded-lg bg-paper-2 px-3 py-2 text-sm"><span className="w-28 shrink-0 text-ink-3">{k}</span><span className="mono min-w-0 flex-1 truncate">{v}</span><CopyBtn text={v} /></div>)}</div>
      )}
    </Tool>
  );
}

function Inspector() {
  const [a, setA] = useState("");
  const [out, setOut] = useState<{ text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const key = validKey(a);
  return (
    <Tool id="address" icon={<Fingerprint size={18} />} title="Address inspector" sub="Wallet, program, mint, or token account; balance and activity">
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!key) return; setBusy(true); setOut(await callTool("address_info", { address: a })); setBusy(false); }}>
        <input className="input mono text-sm" placeholder="Solana address" value={a} onChange={(e) => { setA(e.target.value.trim()); setOut(null); }} />
        <button className="btn btn-clay" disabled={!key || busy}>{busy ? <Spinner /> : <Search size={15} />}</button>
      </form>
      {a && !key && <p className="mt-2 text-sm text-bad">Not a valid Solana address.</p>}
      {key && <div className="mt-3 flex items-center gap-2 rounded-lg bg-paper-2 px-3 py-2 text-sm"><span className="text-ink-3">Type</span><span className="flex-1">{PublicKey.isOnCurve(key.toBytes()) ? "On-curve (can be a wallet)" : "Off-curve (program-derived address)"}</span></div>}
      {out && <pre className="mono mt-3 whitespace-pre-wrap rounded-xl bg-paper-2 p-3 text-xs leading-relaxed text-ink-2">{out.text}</pre>}
      {out && key && <Link href={`/account/${a}`} className="mt-2 inline-block text-sm font-semibold text-clay">Open full account view →</Link>}
    </Tool>
  );
}

type Delegation = { account: string; symbol: string; delegate: string; amount: number; unlimited: boolean };

function Delegations() {
  const { address, openModal, sendAction } = useWallet();
  const [res, setRes] = useState<{ text: string; data?: { delegations: Delegation[] } } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  async function check() {
    if (!address) return openModal();
    setBusy(true); setMsg(null);
    setRes(await callTool<{ delegations: Delegation[] }>("check_delegations", {}, address));
    setBusy(false);
  }
  async function run(tool: string, done: string) {
    if (!address) return;
    setBusy(true); setMsg(null);
    try {
      const r = await callTool(tool, {}, address);
      if (r.isError || !r.action) throw new Error(r.text.replace(/^\w+ failed: /, ""));
      const h = await sendAction(r.action);
      setMsg({ ok: true, t: done, hash: h.at(-1) }); setRes(null);
    } catch (e) { setMsg({ ok: false, t: errorText(e) }); } finally { setBusy(false); }
  }
  const list = res?.data?.delegations ?? [];
  return (
    <Tool id="delegations" icon={<ShieldCheck size={18} />} title="Delegation checker" sub="See who may move your tokens, and revoke it">
      <p className="text-sm text-ink-2">On Solana, a token account can name one <b>delegate</b> allowed to move some or all of its balance. Old dApps sometimes leave these behind.</p>
      <div className="mt-3 flex gap-2">
        <button className="btn btn-clay flex-1" disabled={busy} onClick={check}>{busy ? <Spinner /> : address ? "Scan my wallet" : "Connect wallet"}</button>
        {list.length > 0 && <button className="btn flex-1 !border-bad/30 !text-bad" disabled={busy} onClick={() => run("prepare_revoke", "Revoked.")}>Revoke all</button>}
      </div>
      {res && (list.length ? (
        <div className="mt-3 space-y-1.5">{list.map((d) => <div key={d.account} className={`rounded-lg p-3 text-sm ${d.unlimited ? "bg-bad/8 text-bad" : "bg-paper-2 text-ink-2"}`}><b>{d.symbol}</b>: <span className="mono">{short(d.delegate, 6)}</span> may move {d.unlimited ? "your entire balance" : fmtNum(d.amount)}</div>)}</div>
      ) : <p className="mt-3 rounded-lg bg-ok/8 p-3 text-sm text-ok">{res.text}</p>)}
      <div className="rule my-4" />
      <div className="flex items-center gap-2 text-sm text-ink-2"><Recycle size={15} className="text-clay" /> Empty token accounts each lock ≈0.002 SOL of rent.</div>
      <button className="btn btn-sm mt-2" disabled={busy || !address} onClick={() => run("prepare_close_empty", "Closed. Rent returned to your wallet.")}>Reclaim rent from empty accounts</button>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.t} {msg.hash && <a className="underline" href={EXPLORER(msg.hash)} target="_blank" rel="noreferrer">receipt</a>}</p>}
      <p className="mt-3 text-xs text-ink-3">Want a full sweep? Ask <Link href={`/app?agent=warden&q=${encodeURIComponent("Run a security checkup on my wallet")}`} className="font-semibold text-clay">@warden</Link> for a checkup.</p>
    </Tool>
  );
}


type GradeCheck = { ok: boolean; label: string; detail: string; fix?: { tool: string; label: string; done: string } };
type Report = { score: number; grade: string; checks: GradeCheck[]; netUsd: number; assets: number };

const RENT = 0.00203928;
function gradeOf(score: number) { return score >= 100 ? "A+" : score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F"; }

function buildReport(p: Portfolio, dels: Delegation[]): Report {
  let score = 100;
  const checks: GradeCheck[] = [];
  const unlimited = dels.filter((d) => d.unlimited).length;
  const delPenalty = Math.min(50, unlimited * 25 + (dels.length - unlimited) * 10);
  score -= delPenalty;
  checks.push(dels.length
    ? { ok: false, label: `${dels.length} open delegation${dels.length > 1 ? "s" : ""}`, detail: unlimited ? `${unlimited} can move an entire token balance without asking you.` : "Another address may move some of your tokens.", fix: { tool: "prepare_revoke", label: "Revoke all", done: "Delegations revoked." } }
    : { ok: true, label: "No delegations", detail: "Nobody else can move your tokens." });
  const empty = p.emptyAccounts;
  score -= Math.min(20, empty * 2);
  checks.push(empty
    ? { ok: false, label: `${empty} empty account${empty > 1 ? "s" : ""}`, detail: `≈${fmtNum(empty * RENT)} SOL of rent is stuck in ${empty > 1 ? "them" : "it"}. You can get it back.`, fix: { tool: "prepare_close_empty", label: `Reclaim ${fmtNum(empty * RENT)} SOL`, done: "Closed. Rent returned to your wallet." } }
    : { ok: true, label: "No empty accounts", detail: "No rent is stuck in old token accounts." });
  const spam = p.holdings.filter((h) => h.kind !== "native" && !h.verified && h.usdValue < 0.01).length;
  score -= Math.min(15, spam);
  checks.push(spam
    ? { ok: false, label: `${spam} spam or dust token${spam > 1 ? "s" : ""}`, detail: "Unverified tokens worth under a cent. Never click links in their names or try to sell them on unknown sites." }
    : { ok: true, label: "No spam tokens", detail: "Every token here is verified or has real value." });
  const lowGas = p.native < 0.01;
  if (lowGas) score -= 10;
  checks.push(lowGas
    ? { ok: false, label: "Low SOL for fees", detail: `Only ${fmtNum(p.native)} SOL. Keep at least 0.01 SOL so transactions don't fail.` }
    : { ok: true, label: "Enough SOL for fees", detail: `${fmtNum(p.native)} SOL covers thousands of transactions.` });
  score = Math.max(0, score);
  return { score, grade: gradeOf(score), checks, netUsd: p.totalUsd, assets: p.holdings.length };
}

const GRADE_COLOR: Record<string, string> = { "A+": "text-ok", A: "text-ok", B: "text-ok", C: "text-clay", D: "text-bad", F: "text-bad" };

function ReportCard() {
  const { address, sendAction, openModal } = useWallet();
  const [a, setA] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rep, setRep] = useState<(Report & { addr: string }) | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string; hash?: string } | null>(null);
  const target = a || address || "";
  const key = validKey(target);

  async function scan(addr = target) {
    if (!validKey(addr)) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const [p, d] = await Promise.all([callTool<Portfolio>("get_portfolio", { address: addr }), callTool<{ delegations: Delegation[] }>("check_delegations", { owner: addr })]);
      if (p.isError || !p.data) throw new Error(p.text.replace(/^\w+ failed: /, ""));
      setRep({ ...buildReport(p.data, d.data?.delegations ?? []), addr });
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  async function fix(c: GradeCheck) {
    if (!c.fix || !address) return;
    setBusy(true); setMsg(null);
    try {
      const r = await callTool(c.fix.tool, {}, address);
      if (r.isError || !r.action) throw new Error(r.text.replace(/^\w+ failed: /, ""));
      const h = await sendAction(r.action);
      setMsg({ ok: true, t: c.fix.done, hash: h.at(-1) });
      setTimeout(() => scan(address), 2500);
    } catch (e) { setMsg({ ok: false, t: errorText(e) }); } finally { setBusy(false); }
  }
  const mine = !!rep && rep.addr === address;
  const tweet = rep ? `My Solana wallet got a${/^[AF]/.test(rep.grade) ? "n" : ""} ${rep.grade} (${rep.score}/100) on the Sundial Wallet Report Card ☀\n\nCheck yours free: https://www.sundial-sol.com/utilities#report\n\n$SUNDIAL @SundialSol` : "";

  return (
    <Tool id="report" icon={<GraduationCap size={18} />} title="Wallet report card" sub="Grade any wallet's safety and hygiene, A+ to F, and fix problems in one click">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); scan(); }}>
        <input className="input mono text-sm" placeholder={address ? `Your wallet (${short(address, 4)}) or any address` : "Paste any Solana wallet address"} value={a} onChange={(e) => { setA(e.target.value.trim()); setRep(null); }} />
        <button className="btn btn-clay shrink-0" disabled={!key || busy}>{busy ? <Spinner /> : "Grade it"}</button>
        {!address && !a && <button type="button" className="btn shrink-0" onClick={openModal}>Connect</button>}
      </form>
      {a && !key && <p className="mt-2 text-sm text-bad">Not a valid Solana address.</p>}
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
      {rep && (
        <div className="mt-4 grid gap-4 md:grid-cols-[200px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-2xl bg-paper-2 p-5 text-center">
            <div className={`display text-7xl leading-none ${GRADE_COLOR[rep.grade]}`}>{rep.grade}</div>
            <div className="mt-2 text-sm font-semibold text-ink-2">{rep.score}/100</div>
            <div className="mono mt-1 text-xs text-ink-3">{short(rep.addr, 5)}</div>
            <div className="mt-2 text-xs text-ink-3">{fmtUsd(rep.netUsd)} · {rep.assets} assets</div>
          </div>
          <div className="space-y-2">
            {rep.checks.map((c) => (
              <div key={c.label} className={`flex items-start gap-3 rounded-xl p-3 text-sm ${c.ok ? "bg-ok/8" : "bg-bad/8"}`}>
                {c.ok ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok" /> : <AlertTriangle size={17} className="mt-0.5 shrink-0 text-bad" />}
                <div className="min-w-0 flex-1"><div className="font-semibold text-ink">{c.label}</div><div className="text-ink-2">{c.detail}</div></div>
                {c.fix && mine && <button className="btn btn-sm shrink-0" disabled={busy} onClick={() => fix(c)}>{c.fix.label}</button>}
              </div>
            ))}
            {!mine && rep.checks.some((c) => c.fix) && <p className="text-xs text-ink-3">Connect this wallet to fix these in one click.</p>}
            {msg && <p className={`text-sm ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.t} {msg.hash && <a className="underline" href={EXPLORER(msg.hash)} target="_blank" rel="noreferrer">receipt</a>}</p>}
            <a className="btn btn-sm btn-sun" href={`https://x.com/intent/tweet?text=${encodeURIComponent(tweet)}`} target="_blank" rel="noreferrer">Share my grade on X <ExternalLink size={12} /></a>
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-3">Read-only: grading never asks for a signature. Fixes are prepared as transactions you approve in your own wallet.</p>
    </Tool>
  );
}

function Decoder() {
  const [data, setData] = useState("");
  const out = useMemo(() => {
    const d = data.trim();
    if (!d) return null;
    let bytes: Uint8Array | null = null;
    try { bytes = Uint8Array.from(atob(d), (c) => c.charCodeAt(0)); } catch { try { bytes = bs58.decode(d); } catch { /* neither */ } }
    if (!bytes) return { err: "Paste a serialized transaction in base64 or base58." };
    try {
      const tx = VersionedTransaction.deserialize(bytes);
      const m = tx.message;
      const keys = m.staticAccountKeys.map((k) => k.toBase58());
      const ixs = m.compiledInstructions.map((ix) => { const pid = keys[ix.programIdIndex] ?? "?"; return { program: programLabel(pid) ?? short(pid, 6), pid, accounts: ix.accountKeyIndexes.length, data: ix.data.length }; });
      const signed = tx.signatures.filter((s) => s.some((b) => b !== 0)).length;
      return { version: m.version, feePayer: keys[0], signers: m.header.numRequiredSignatures, signed, blockhash: m.recentBlockhash, keys: keys.length, lookups: m.addressTableLookups.length, ixs };
    } catch (e) { return { err: `Couldn't decode: ${errorText(e)}` }; }
  }, [data]);
  return (
    <Tool id="decode" icon={<Binary size={18} />} title="Transaction decoder" sub="See what a transaction asks your wallet to sign">
      <textarea className="input mono min-h-24 text-xs" placeholder="AQAAAAAAAAAA… (base64) or base58" value={data} onChange={(e) => setData(e.target.value)} />
      {out && ("err" in out ? <p className="mt-2 text-sm text-ink-3">{out.err}</p> : (
        <div className="mt-3 space-y-1 rounded-xl bg-paper-2 p-3 text-xs">
          <div className="mono"><span className="text-ink-3">version</span> {String(out.version)} · <span className="text-ink-3">signers</span> {out.signed}/{out.signers} · <span className="text-ink-3">accounts</span> {out.keys}{out.lookups ? ` + ${out.lookups} lookup table(s)` : ""}</div>
          <div className="mono break-all"><span className="text-ink-3">fee payer</span> {out.feePayer}</div>
          {out.ixs.map((ix, i) => <div key={i} className="mono"><span className="font-semibold text-clay">#{i + 1} {ix.program}</span> <span className="text-ink-3">· {ix.accounts} accounts · {ix.data} bytes data</span></div>)}
        </div>
      ))}
    </Tool>
  );
}

function AtaDeriver() {
  const [owner, setOwner] = useState("");
  const [mint, setMint] = useState("");
  const o = validKey(owner), m = validKey(mint);
  const rows = o && m ? [["SPL Token", TOKEN_PROGRAM_ID], ["Token-2022", TOKEN_2022_PROGRAM_ID]].map(([label, pid]) => { try { return [label as string, getAssociatedTokenAddressSync(m, o, true, pid as PublicKey).toBase58()]; } catch { return [label as string, "—"]; } }) : [];
  return (
    <Tool id="ata" icon={<KeyRound size={18} />} title="Token account finder" sub="Derive a wallet's associated token account for a mint">
      <div className="space-y-2">
        <input className="input mono text-sm" placeholder="Wallet address" value={owner} onChange={(e) => setOwner(e.target.value.trim())} />
        <input className="input mono text-sm" placeholder="Token mint address" value={mint} onChange={(e) => setMint(e.target.value.trim())} />
      </div>
      {rows.length > 0 && <div className="mt-3 space-y-1.5">{rows.map(([k, v]) => <div key={k} className="flex items-center gap-3 rounded-lg bg-paper-2 px-3 py-2 text-sm"><span className="w-24 shrink-0 text-ink-3">{k}</span><Link href={`/account/${v}`} className="mono min-w-0 flex-1 truncate hover:text-clay">{v}</Link><CopyBtn text={v} /></div>)}</div>}
      {(owner && !o) || (mint && !m) ? <p className="mt-2 text-sm text-bad">Both must be valid Solana addresses.</p> : null}
    </Tool>
  );
}

function TxLookup() {
  const router = useRouter();
  const [h, setH] = useState("");
  const ok = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(h);
  return (
    <Tool id="tx" icon={<Search size={18} />} title="Transaction lookup" sub="Open any Solana transaction in a readable view">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (ok) router.push(`/tx/${h}`); }}>
        <input className="input mono text-sm" placeholder="Transaction signature (~88 characters)" value={h} onChange={(e) => setH(e.target.value.trim())} />
        <button className="btn btn-clay" disabled={!ok}>Open</button>
      </form>
    </Tool>
  );
}

export default function Utilities() {
  const nav = [["report", "Report card"], ["network", "Network"], ["delegations", "Delegations"], ["units", "Units"], ["address", "Address"], ["decode", "Decoder"], ["ata", "Token accounts"], ["tx", "Tx lookup"]];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <PageHead kicker="Toolbox" title="Utilities" sub={`Everyday tools for ${CHAIN_NAME}: network health, delegations and rent, conversions, and decoding. Everything runs in your browser or reads public chain data.`} />
      <div className="mb-5 flex flex-wrap gap-1.5">{nav.map(([id, l]) => <a key={id} href={`#${id}`} className="tag !bg-card hover:border-clay">{l}</a>)}</div>
      <div className="space-y-5">
        <ReportCard />
        <Network />
        <div className="grid gap-5 lg:grid-cols-2">
          <Delegations />
          <Units />
          <Inspector />
          <Decoder />
          <AtaDeriver />
          <TxLookup />
        </div>
      </div>
    </div>
  );
}
