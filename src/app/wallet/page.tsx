"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Wallet as WalletIcon, Search } from "lucide-react";
import PortfolioView from "@/components/PortfolioView";
import { PageHead, useMounted } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { CHAIN_NAME } from "@/lib/constants";

export default function WalletPage() {
  const { address, openModal } = useWallet();
  const mounted = useMounted();
  const router = useRouter();
  const [look, setLook] = useState("");
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
      <PageHead kicker="Your money" title="Wallet" sub={`Holdings, sending, rent, and history on ${CHAIN_NAME}, all in one place.`} />
      {mounted && address ? (
        <PortfolioView address={address} own />
      ) : (
        <div className="card mx-auto max-w-xl p-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sun-soft text-clay"><WalletIcon size={26} /></span>
          <div className="display mt-5 text-2xl">Connect a wallet to begin</div>
          <p className="mt-2 text-ink-2">Sundial reads your balances and prepares transactions. Your wallet signs them. We never see your keys.</p>
          <button className="btn btn-clay mt-6" onClick={openModal}>Connect wallet</button>
          <div className="rule my-7" />
          <form onSubmit={(e) => { e.preventDefault(); if (look.trim()) router.push(`/account/${look.trim()}`); }} className="flex gap-2">
            <input className="input mono text-sm" placeholder="Or look up any Solana address" value={look} onChange={(e) => setLook(e.target.value)} />
            <button className="btn"><Search size={15} /></button>
          </form>
        </div>
      )}
    </div>
  );
}
