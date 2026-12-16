"use client";
import { WalletProvider } from "@/lib/wallet";
import WalletModal from "./WalletModal";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WalletProvider>
      {children}
      <WalletModal />
    </WalletProvider>
  );
}
