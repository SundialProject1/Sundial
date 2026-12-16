"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessagesSquare, LineChart, Repeat, Wallet, Bot, Sparkles, Menu, X, Wrench, History, Code2, BookOpen, Settings, Gauge, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Wordmark } from "./Logo";
import WalletButton from "./WalletButton";
import XLink from "./XLink";
import { useStore, ownerKey } from "@/lib/store";
import { useWallet } from "@/lib/wallet";
import { callTool } from "@/lib/useApi";
import { CHAIN_NAME, NETWORK, FAUCET_URL } from "@/lib/constants";

const NAV = [
  { href: "/app", label: "Talk", icon: MessagesSquare },
  { href: "/markets", label: "Markets", icon: LineChart },
  { href: "/swap", label: "Swap", icon: Repeat },
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/agents", label: "Agents", icon: Bot },
];
const MORE = [
  { href: "/utilities", label: "Utilities", icon: Gauge },
  { href: "/workshop", label: "Workshop", icon: Wrench },
  { href: "/rays", label: "Rays", icon: Sparkles },
  { href: "/history", label: "History", icon: History },
  { href: "/developers", label: "Developers", icon: Code2 },
  { href: "/guide", label: "Guide", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

function RayPill() {
  const { address } = useWallet();
  const owner = ownerKey(address);
  const ensure = useStore((s) => s.ensureRays);
  const lots = useStore((s) => s.rays[owner]?.lots);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); ensure(owner); }, [owner, ensure]);
  const bal = mounted && lots ? lots.filter((l) => l.expiresAt > Date.now()).reduce((s, l) => s + l.remaining, 0) : 0;
  return (
    <Link href="/rays" className="tag hidden !bg-card sm:inline-flex" title="Rays power your agents">
      <Sparkles size={12} className="text-clay" /> <span className="mono">{mounted ? bal.toFixed(2) : "—"}</span> Rays
    </Link>
  );
}

type Net = { slot: number; tps: number | null; latencyMs: number } | null;
function NetworkChip() {
  const [net, setNet] = useState<Net>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => callTool<NonNullable<Net>>("network_info", {}).then((r) => { if (!alive) return; if (r.data) { setNet(r.data); setDown(false); } else setDown(true); }).catch(() => alive && setDown(true));
    load();
    const id = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  return (
    <Link href="/utilities" className="block rounded-xl border border-line bg-card p-3 text-xs shadow-[var(--shadow-sm)] hover:border-line-strong">
      <div className="flex items-center gap-2 font-semibold text-ink">
        <span className={down ? "h-[7px] w-[7px] rounded-full bg-bad" : "live-dot"} /> {CHAIN_NAME}
        <span className="tag ml-auto !py-0 !text-[10px] uppercase">{NETWORK}</span>
      </div>
      <div className="mono mt-2 grid grid-cols-2 gap-1 text-ink-3">
        <span>slot</span><span className="text-right text-ink-2">{net ? net.slot.toLocaleString() : "…"}</span>
        <span>tps</span><span className="text-right text-ink-2">{net?.tps ? Math.round(net.tps).toLocaleString() : "…"}</span>
        <span>rpc</span><span className="text-right text-ink-2">{net ? `${net.latencyMs} ms` : down ? "down" : "…"}</span>
      </div>
    </Link>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const isLanding = path === "/";
  const active = (href: string) => path === href || path.startsWith(href + "/");

  if (isLanding) {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="glass sticky top-0 z-40 border-x-0 border-t-0">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5">
            <Link href="/" className="shrink-0"><Wordmark /></Link>
            <nav className="hidden items-center gap-1 text-sm font-medium text-ink-2 md:flex">
              {[...NAV.slice(1, 5), MORE[0]].map((n) => <Link key={n.href} href={n.href} className="rounded-lg px-3 py-1.5 hover:bg-paper-2 hover:text-ink">{n.label}</Link>)}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <XLink className="btn btn-ghost btn-sm !px-2.5" size={17} />
              <WalletButton compact />
              <Link href="/app" className="btn btn-ink btn-sm hidden sm:inline-flex">Open app</Link>
            </div>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </div>
    );
  }

  const Side = (
    <div className="flex h-full flex-col gap-1 p-4">
      <Link href="/" className="mb-5 px-2 pt-1"><Wordmark /></Link>
      <div className="kicker px-3 pb-1">Main</div>
      {NAV.map((n) => <Link key={n.href} href={n.href} data-active={active(n.href)} className="nav-link"><n.icon size={17} /> {n.label}</Link>)}
      <div className="kicker px-3 pb-1 pt-5">More</div>
      {MORE.map((n) => <Link key={n.href} href={n.href} data-active={active(n.href)} className="nav-link"><n.icon size={17} /> {n.label}</Link>)}
      <div className="mt-auto space-y-2 pt-5">
        <NetworkChip />
        <div className="flex gap-1.5 px-1 text-[11px] text-ink-3">
          <XLink className="hover:text-ink" size={11} label />
          <span>·</span>
          <a href="https://status.solana.com" target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-ink">Status <ExternalLink size={10} /></a>
          {FAUCET_URL && <><span>·</span><a href={FAUCET_URL} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-ink">Faucet <ExternalLink size={10} /></a></>}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-line bg-paper/70 backdrop-blur lg:block">{Side}</aside>
      {menu && (
        <div className="fixed inset-0 z-50 bg-ink/25 backdrop-blur-sm lg:hidden" onClick={() => setMenu(false)}>
          <aside className="h-full w-72 overflow-y-auto border-r border-line bg-paper rise" onClick={(e) => { e.stopPropagation(); if ((e.target as HTMLElement).closest("a")) setMenu(false); }}>{Side}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        <header className="glass sticky top-0 z-40 border-x-0 border-t-0">
          <div className="flex h-14 items-center gap-2 px-4 md:px-6">
            <button className="btn btn-ghost btn-sm !p-2 lg:hidden" aria-label="Menu" onClick={() => setMenu((m) => !m)}>{menu ? <X size={18} /> : <Menu size={18} />}</button>
            <Link href="/" className="lg:hidden"><Wordmark /></Link>
            <div className="ml-auto flex items-center gap-2">
              <RayPill />
              <WalletButton compact />
            </div>
          </div>
        </header>
        <main className="flex-1 pb-24 lg:pb-8">{children}</main>
        <nav className="glass fixed inset-x-3 bottom-3 z-40 flex justify-between rounded-2xl p-1.5 shadow-[var(--shadow-lg)] lg:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold ${active(n.href) ? "bg-ink text-white" : "text-ink-2"}`}>
              <n.icon size={18} /> {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
