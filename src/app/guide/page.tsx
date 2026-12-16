import Link from "next/link";
import { PageHead } from "@/components/ui";
import { CHAIN_NAME, FAUCET_URL, EXPLORER_BASE, BASE_FEE_NATIVE, NETWORK } from "@/lib/constants";

const SECTIONS = [
  { id: "start", t: "Getting started", b: <><p>1. Click <b>Connect</b> and pick your wallet. Phantom, Solflare, Backpack, and any Wallet Standard wallet appear automatically.</p><p>2. Make sure the wallet holds a little SOL. Every transaction pays a small fee in SOL, and sending a token to someone for the first time pays ≈0.002 SOL of rent for their token account{FAUCET_URL && <>. On devnet, grab free SOL from the <a className="underline" href={FAUCET_URL} target="_blank" rel="noreferrer">faucet</a></>}.</p><p>3. Open <Link href="/app" className="underline">Talk</Link> and ask for what you want.</p></> },
  { id: "approve", t: "How approvals work", b: <><p>Agents never hold your keys. When an agent wants to swap, send, wrap, revoke, or close accounts, it builds an unsigned transaction and shows it as a card with the exact amounts. Click <b>Approve in wallet</b>: Sundial refreshes the transaction&apos;s blockhash so it can&apos;t go stale, then your wallet simulates it and asks you to sign. If you click <b>Not now</b> or reject in the wallet, nothing happens.</p></> },
  { id: "agents", t: "Agents and @mentions", b: <><p>Sundial is the concierge and can do everything. Compass researches tokens and addresses, Courier trades and pays, Ledger keeps the books, and Warden handles delegations, rent, and network health. Type <code className="mono">@warden</code> at the start of a message, or pick from the menu at the top of the chat, to switch. Build your own in the <Link href="/workshop" className="underline">Workshop</Link>.</p></> },
  { id: "swaps", t: "Swaps", b: <><p>Swaps are routed through Jupiter, which finds the best price across Raydium, Orca, Meteora, and every other major Solana DEX. SOL is wrapped and unwrapped automatically inside the swap. Many tokens copy famous tickers, so check the mint and the verified tick before buying something new, or ask Compass for a report.</p></> },
  { id: "utilities", t: "Utilities", b: <><p>The <Link href="/utilities" className="underline">Utilities</Link> page has live network health (TPS, priority fees, cost per transaction), a delegation checker with revoke, a rent reclaimer, a lamports/SOL converter, an address inspector, a transaction decoder, a token-account finder, and transaction lookup.</p></> },
  { id: "rays", t: "Rays", b: <><p>Rays pay for agent messages. One Ray costs $1 and covers about 100 messages. Every new wallet gets 5 free Rays. Top up from 10 Rays with SOL or USDC on the <Link href="/rays" className="underline">Rays page</Link>. Rays expire after one year, and the soonest-expiring are used first. Purchases are non-refundable.</p></> },
  { id: "fees", t: "Fees", b: <><p>Agent-prepared transfers include a {BASE_FEE_NATIVE} SOL service fee, added to the same transaction. Swaps pay only Jupiter&apos;s route fees. Network fees are paid in SOL by your wallet as usual. Research, prices, portfolio views, and utilities are free.</p></> },
  { id: "network", t: "Network details", b: <><p className="mono text-sm">Network: {CHAIN_NAME}<br />Cluster: {NETWORK === "mainnet" ? "mainnet-beta" : "devnet"}<br />Currency: SOL (9 decimals)<br />Explorer: {EXPLORER_BASE}</p></> },
  { id: "mobile", t: "Install on your phone", b: <><p>Sundial works as an app on your home screen. On iPhone, open the site in Safari, tap Share, then <b>Add to Home Screen</b>. On Android, open the Chrome menu and tap <b>Install app</b>. For signing on mobile, open Sundial inside your wallet&apos;s built-in browser (Phantom, Solflare, and Backpack all have one).</p></> },
  { id: "privacy", t: "Privacy and data", b: <><p>Conversations, custom agents, and your Ray ledger are stored in your browser. Messages are sent to the AI model to generate replies. Balances are read from the public {CHAIN_NAME} chain; token data and prices come from Jupiter.</p></> },
];

export default function Guide() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <PageHead kicker="Read me" title="Guide" sub="Everything you need to know, in about five minutes." />
      <div className="grid gap-8 md:grid-cols-[200px_1fr]">
        <nav className="sticky top-20 hidden h-fit space-y-0.5 md:block">{SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`} className="nav-link !py-1.5 !text-sm">{s.t}</a>)}</nav>
        <div className="space-y-4">{SECTIONS.map((s) => <section key={s.id} id={s.id} className="card scroll-mt-20 p-6"><h2 className="text-xl font-semibold">{s.t}</h2><div className="mt-2 space-y-2 leading-relaxed text-ink-2">{s.b}</div></section>)}</div>
      </div>
    </div>
  );
}
