"use client";
import { X, ExternalLink, Wallet } from "lucide-react";
import { useWallet, errorText } from "@/lib/wallet";
import { CHAIN_NAME } from "@/lib/constants";
import { useState } from "react";
import { Spinner } from "./ui";

const SUGGESTED = [
  { name: "Phantom", url: "https://phantom.com/download" },
  { name: "Solflare", url: "https://solflare.com/download" },
  { name: "Backpack", url: "https://backpack.app/download" },
];

export default function WalletModal() {
  const { modalOpen, closeModal, wallets, connect, connecting } = useWallet();
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  if (!modalOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/25 p-4 backdrop-blur-sm sm:items-center" onClick={closeModal}>
      <div className="card w-full max-w-sm p-5 shadow-[var(--shadow-lg)] rise" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div>
            <div className="display text-xl">Connect a wallet</div>
            <div className="text-xs text-ink-3">{CHAIN_NAME}</div>
          </div>
          <button className="btn btn-ghost btn-sm !p-2" onClick={closeModal} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="mt-4 space-y-2">
          {wallets.map((w) => (
            <button key={w.name} disabled={connecting} onClick={async () => { setErr(null); setPicked(w.name); try { await connect(w); } catch (e) { setErr(errorText(e)); } }}
              className="flex w-full items-center gap-3 rounded-xl border border-line bg-card p-3 text-left transition hover:border-clay hover:bg-sun-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {w.icon ? <img src={w.icon} alt="" className="h-8 w-8 rounded-lg" /> : <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-paper-2"><Wallet size={16} /></span>}
              <span className="flex-1 font-semibold">{w.name}</span>
              {connecting && picked === w.name ? <Spinner /> : <span className="text-xs text-ink-3">Detected</span>}
            </button>
          ))}
          {wallets.length === 0 && (
            <div className="rounded-xl border border-dashed border-line bg-paper p-4 text-sm text-ink-2">
              No Solana wallet found. Install one, then refresh this page:
              <div className="mt-3 flex flex-wrap gap-2">
                {SUGGESTED.map((s) => <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="btn btn-sm">{s.name} <ExternalLink size={12} /></a>)}
              </div>
            </div>
          )}
        </div>
        {err && <p className="mt-3 text-sm text-bad">{err}</p>}
        <p className="mt-4 text-xs text-ink-3">Any Wallet Standard wallet works. Your keys never leave your wallet.</p>
      </div>
    </div>
  );
}
