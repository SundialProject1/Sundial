"use client";
import { Wallet, LogOut, Copy, Check, ExternalLink, ChevronDown } from "lucide-react";
import { useState } from "react";
import { useWallet } from "@/lib/wallet";
import { short } from "@/lib/format";
import { CHAIN_NAME, EXPLORER_ACCOUNT } from "@/lib/constants";

export default function WalletButton({ compact = false }: { compact?: boolean }) {
  const { address, disconnect, connecting, wallet, openModal } = useWallet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!address) {
    return (
      <button className="btn btn-clay btn-sm" onClick={openModal} disabled={connecting}>
        <Wallet size={15} /> {connecting ? "Connecting…" : compact ? "Connect" : "Connect wallet"}
      </button>
    );
  }
  return (
    <div className="relative">
      <button className="btn btn-sm" onClick={() => setOpen((o) => !o)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {wallet?.icon ? <img src={wallet.icon} alt="" className="h-4 w-4 rounded" /> : <span className="live-dot" />}
        <span className="mono text-xs">{short(address)}</span>
        <ChevronDown size={13} className="text-ink-3" />
      </button>
      {open && (
        <div className="card absolute right-0 z-50 mt-2 w-60 p-1.5 shadow-[var(--shadow-lg)] rise" onMouseLeave={() => setOpen(false)}>
          <div className="px-3 py-2 text-xs text-ink-3">{wallet?.name ?? "Wallet"} · {CHAIN_NAME}</div>
          <button className="btn btn-ghost btn-sm w-full justify-start" onClick={() => { navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy address"}
          </button>
          <a className="btn btn-ghost btn-sm w-full justify-start" href={EXPLORER_ACCOUNT(address)} target="_blank" rel="noreferrer"><ExternalLink size={15} /> View on Solscan</a>
          <button className="btn btn-ghost btn-sm w-full justify-start" onClick={() => { openModal(); setOpen(false); }}>
            <Wallet size={15} /> Change wallet
          </button>
          <button className="btn btn-ghost btn-sm w-full justify-start !text-bad" onClick={() => { disconnect(); setOpen(false); }}>
            <LogOut size={15} /> Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
