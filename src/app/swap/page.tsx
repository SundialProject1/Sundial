"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDownUp, ExternalLink, Info } from "lucide-react";
import TokenPicker from "@/components/TokenPicker";
import type { Token } from "@/lib/market";
import { callTool } from "@/lib/useApi";
import { useWallet, errorText } from "@/lib/wallet";
import { fmtNum, fmtUsd } from "@/lib/format";
import { EXPLORER, NATIVE, USDC_MINT, SWAPS_ENABLED, DEX_NAME } from "@/lib/constants";
import { useStore } from "@/lib/store";
import { PageHead, Spinner } from "@/components/ui";

type QuoteData = { out: number; min: number; impact: number; via: string; mode: "swap"; output: Token };

async function tokenFor(id: string): Promise<Token | null> {
  const r = await fetch(`/api/market?list=token&id=${id}`);
  return r.ok ? r.json() : null;
}

function SwapInner() {
  const params = useSearchParams();
  const { address, openModal, sendAction } = useWallet();
  const slippage = useStore((s) => s.slippageBps);
  const [inTok, setIn] = useState<Token | null>(null);
  const [outTok, setOut] = useState<Token | null>(null);
  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [qErr, setQErr] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [bal, setBal] = useState<Record<string, number>>({});

  useEffect(() => {
    tokenFor(params.get("in") || NATIVE).then(setIn);
    tokenFor(params.get("out") || USDC_MINT).then(setOut);
  }, [params]);

  useEffect(() => {
    if (!address) { setBal({}); return; }
    fetch(`/api/portfolio/${address}`).then((r) => r.json()).then((p) => {
      if (p.holdings) setBal(Object.fromEntries(p.holdings.filter((h: { kind: string; id: string }) => h.kind === "native" || h.id !== NATIVE).map((h: { id: string; amount: number }) => [h.id, h.amount])));
    }).catch(() => {});
  }, [address, hash]);

  useEffect(() => {
    setQuote(null); setQErr(null);
    const a = parseFloat(amount);
    if (!inTok || !outTok || !a || a <= 0 || inTok.id === outTok.id) return;
    setQuoting(true);
    const id = setTimeout(async () => {
      const r = await callTool<QuoteData>("swap_quote", { input_token: inTok.id, output_token: outTok.id, amount: a, slippage_bps: slippage });
      setQuoting(false);
      if (r.isError) setQErr(r.text.replace(/^swap_quote failed: /, "")); else setQuote(r.data ?? null);
    }, 400);
    return () => { clearTimeout(id); setQuoting(false); };
  }, [amount, inTok, outTok, slippage]);

  async function doSwap() {
    if (!address) { openModal(); return; }
    if (!inTok || !outTok) return;
    setBusy(true); setErr(null); setHash(null);
    try {
      const r = await callTool("prepare_swap", { input_token: inTok.id, output_token: outTok.id, amount: parseFloat(amount), slippage_bps: slippage }, address);
      if (r.isError || !r.action) throw new Error(r.text.replace(/^prepare_swap failed: /, ""));
      const steps = r.action.steps;
      const hashes = await sendAction(r.action, (i, h) => setProgress(h ? null : `${steps[i].label} (${i + 1}/${steps.length})`));
      setHash(hashes.at(-1) ?? null); setAmount("");
    } catch (e) {
      setErr(errorText(e));
    } finally { setBusy(false); setProgress(null); }
  }

  const inBal = inTok ? bal[inTok.id] : undefined;
  const verb = "Swap";

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <PageHead kicker={`Best route across Solana via ${DEX_NAME}`} title="Swap" />
      {!SWAPS_ENABLED && (
        <div className="mb-4 flex gap-2 rounded-xl border border-sky/25 bg-sky/5 p-3 text-sm text-ink-2"><Info size={16} className="mt-0.5 shrink-0 text-sky" /> Swaps run through Jupiter, which only works on mainnet. This deployment is on devnet.</div>
      )}
      <div className="card p-2 shadow-[var(--shadow-lg)]">
        <div className="rounded-2xl bg-paper-2 p-4">
          <div className="flex justify-between text-xs font-medium text-ink-3"><span>You pay</span>{inBal != null && <button onClick={() => setAmount(String(inTok?.id === NATIVE ? Math.max(0, +(inBal - 0.01).toFixed(9)) : inBal))} className="hover:text-clay">Balance {fmtNum(inBal)} · <span className="font-semibold text-clay">Max</span></button>}</div>
          <div className="mt-2 flex items-center gap-3">
            <input inputMode="decimal" className="mono min-w-0 flex-1 bg-transparent text-3xl font-semibold outline-none placeholder:text-ink-3" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
            <TokenPicker token={inTok} onPick={setIn} />
          </div>
          <div className="mono mt-1 h-4 text-xs text-ink-3">{inTok?.usdPrice && amount ? fmtUsd(parseFloat(amount) * inTok.usdPrice) : ""}</div>
        </div>
        <div className="relative z-10 -my-4 flex justify-center">
          <button className="flex h-10 w-10 items-center justify-center rounded-xl border-4 border-card bg-paper-3 text-ink-2 transition hover:rotate-180 hover:bg-sun hover:text-clay-deep" onClick={() => { setIn(outTok); setOut(inTok); }} aria-label="Flip"><ArrowDownUp size={16} /></button>
        </div>
        <div className="rounded-2xl border border-line-soft bg-card p-4">
          <div className="text-xs font-medium text-ink-3">You receive</div>
          <div className="mt-2 flex items-center gap-3">
            <div className="mono min-w-0 flex-1 truncate text-3xl font-semibold">{quoting ? <Spinner size={22} /> : quote ? fmtNum(quote.out) : <span className="text-ink-3">0</span>}</div>
            <TokenPicker token={outTok} onPick={setOut} />
          </div>
          <div className="mono mt-1 h-4 text-xs text-ink-3">{quote && outTok?.usdPrice ? fmtUsd(quote.out * outTok.usdPrice) : ""}</div>
        </div>

        <div className="px-3 pb-3">
          {quote && (
            <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-sm">
              <dt className="text-ink-3">Minimum received</dt><dd className="mono text-right">{fmtNum(quote.min)} {outTok?.symbol}</dd>
              <dt className="text-ink-3">Price impact</dt><dd className={`mono text-right ${quote.impact > 3 ? "text-bad" : ""}`}>{quote.impact.toFixed(3)}%</dd>
              <dt className="text-ink-3">Slippage</dt><dd className="mono text-right">{(slippage / 100).toFixed(2)}%</dd>
              <dt className="text-ink-3">Route</dt><dd className="mono truncate text-right">{quote.via}</dd>
            </dl>
          )}
          {qErr && <p className="mt-3 text-sm text-bad">{qErr}</p>}

          <button className="btn btn-clay mt-4 w-full !py-3.5 text-base" disabled={busy || (!!address && !quote)} onClick={doSwap}>
            {busy ? <><Spinner /> {progress ?? "Preparing…"}</> : !address ? "Connect wallet" : quote ? `${verb} ${inTok?.symbol} → ${outTok?.symbol}` : "Enter an amount"}
          </button>
          {hash && <a href={EXPLORER(hash)} target="_blank" rel="noreferrer" className="mt-3 flex items-center justify-center gap-1 text-sm font-semibold text-ok underline">Done! View on Solscan <ExternalLink size={13} /></a>}
          {err && <p className="mt-3 text-sm text-bad">{err}</p>}
        </div>
      </div>
      <p className="mt-5 text-center text-xs text-ink-3">Prefer talking? Tell Courier: “swap 0.1 SOL to USDC”. Max leaves 0.01 SOL for fees and rent.</p>
    </div>
  );
}

export default function SwapPage() { return <Suspense><SwapInner /></Suspense>; }
