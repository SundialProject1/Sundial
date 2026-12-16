"use client";
import { useState } from "react";
import { Check, ExternalLink, X, Circle } from "lucide-react";
import type { PendingAction } from "@/lib/actions";
import { useWallet, errorText, isUserReject } from "@/lib/wallet";
import { EXPLORER, CHAIN_ID, CHAIN_NAME } from "@/lib/constants";
import { short } from "@/lib/format";
import { Spinner } from "./ui";

export type ActionStatus = "pending" | "sent" | "failed" | "declined";

export default function ActionCard({ action, status, hash, error, onResult }: {
  action: PendingAction; status: ActionStatus; hash?: string; error?: string;
  onResult: (r: { status: ActionStatus; hash?: string; error?: string }) => void;
}) {
  const { address, openModal, sendAction } = useWallet();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(-1);
  const [done, setDone] = useState<string[]>([]);
  const steps = action.steps ?? [];
  const staleChain = action.chainId !== CHAIN_ID;
  const otherWallet = !!address && !!action.wallet && action.wallet !== address;

  async function approve() {
    if (!address) { openModal(); return; }
    setBusy(true); setDone([]);
    try {
      const hashes = await sendAction(action, (i, h) => { setStep(i); if (h) setDone((d) => [...d, h]); });
      onResult({ status: "sent", hash: hashes[hashes.length - 1] });
    } catch (e) {
      onResult({ status: isUserReject(e) ? "declined" : "failed", error: errorText(e) });
    } finally {
      setBusy(false); setStep(-1);
    }
  }

  const label = status === "pending" ? "Waiting for your approval" : status === "sent" ? "Confirmed on Solana" : status === "declined" ? "Declined" : "Didn't go through";
  const tone = status === "sent" ? "bg-ok/10 text-ok border-ok/25" : status === "failed" ? "bg-bad/10 text-bad border-bad/25" : status === "pending" ? "bg-sun-soft text-clay-deep border-clay/25" : "bg-paper-2 text-ink-3 border-line";

  return (
    <div className={`my-3 overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow)] ${status === "pending" ? "border-clay/35" : "border-line"}`}>
      <div className="flex items-start justify-between gap-3 border-b border-line-soft bg-paper/60 px-4 py-3">
        <div>
          <div className="kicker">{label}</div>
          <div className="display mt-0.5 text-lg">{action.title}</div>
        </div>
        <span className={`tag ${tone}`}>{action.kind}</span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 px-4 py-3 text-sm">
        {Object.entries(action.details).map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-ink-3">{k}</dt><dd className="mono break-all text-right text-[13px]">{v.length > 44 ? short(v, 6) : v}</dd></div>
        ))}
      </dl>
      {steps.length > 1 && (
        <ol className="mx-4 mb-3 space-y-1 rounded-xl bg-paper-2 p-3 text-sm">
          {steps.map((s, i) => {
            const ok = i < done.length || status === "sent";
            const running = busy && step === i && !ok;
            return (
              <li key={i} className="flex items-center gap-2">
                {ok ? <Check size={14} className="text-ok" /> : running ? <Spinner size={13} /> : <Circle size={12} className="text-ink-3" />}
                <span className={ok ? "text-ink" : "text-ink-2"}>{i + 1}. {s.label}</span>
                {done[i] && <a href={EXPLORER(done[i])} target="_blank" rel="noreferrer" className="mono ml-auto text-xs text-clay underline">{short(done[i], 4)}</a>}
              </li>
            );
          })}
        </ol>
      )}
      {status === "pending" && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-4 py-3">
          {staleChain ? <p className="text-sm text-bad">This was prepared for another network. Ask the agent to prepare it again for {CHAIN_NAME}.</p> : otherWallet ? <p className="text-sm text-bad">This was prepared for a different wallet ({short(action.wallet, 4)}). Ask the agent to prepare it again.</p> : <>
            <button className="btn btn-clay btn-sm" onClick={approve} disabled={busy}>{busy ? <><Spinner size={14} /> Check your wallet{steps.length > 1 ? ` (${step + 1}/${steps.length})` : ""}…</> : <><Check size={15} /> Approve in wallet{steps.length > 1 ? ` · ${steps.length} steps` : ""}</>}</button>
            <button className="btn btn-sm" onClick={() => onResult({ status: "declined" })} disabled={busy}><X size={15} /> Not now</button>
          </>}
        </div>
      )}
      {(hash || error) && (
        <div className="border-t border-line-soft px-4 py-3">
          {hash && <a href={EXPLORER(hash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-clay underline">View on Solscan <ExternalLink size={13} /></a>}
          {error && status !== "declined" && <p className="text-sm text-bad">{error}</p>}
        </div>
      )}
    </div>
  );
}
