"use client";
import { useParams } from "next/navigation";
import PortfolioView from "@/components/PortfolioView";
import { PageHead } from "@/components/ui";
import { useWallet } from "@/lib/wallet";

export default function AccountPage() {
  const { address } = useParams<{ address: string }>();
  const { address: mine } = useWallet();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
      <PageHead kicker="Public view" title="Account" />
      <PortfolioView address={address} own={!!mine && mine === address} />
    </div>
  );
}
