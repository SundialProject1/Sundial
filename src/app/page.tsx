import Link from "next/link";
import { ArrowRight, ShieldCheck, Search, Repeat, Send, Users, Wrench, Plug, Sparkles, ShieldAlert, Gauge, Recycle, Check } from "lucide-react";
import { SundialMark } from "@/components/Logo";
import FrescoScene from "@/components/FrescoScene";
import XLink from "@/components/XLink";
import { BUILT_IN_AGENTS } from "@/lib/agents";
import { HUE_BG } from "@/lib/useAgents";
import LivePrices from "@/components/LivePrices";
import { CHAIN_NAME, BASE_FEE_NATIVE, TOKEN_SYMBOL, TOKEN_BUY_URL, TOKEN_CHART_URL } from "@/lib/constants";
import TokenCA from "@/components/TokenCA";

const MOTTO = "Nihil movetur nisi te probante";

function SectionHead({ kicker, title, sub, center = false }: { kicker: string; title: string; sub?: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <div className="kicker">{kicker}</div>
      <h2 className="mt-3 text-3xl leading-tight md:text-[2.6rem]">{title}</h2>
      {sub && <p className="serif mt-3 text-xl leading-relaxed text-ink-2 md:text-[1.35rem]">{sub}</p>}
    </div>
  );
}

export default function Landing() {
  return (
    <div className="overflow-hidden">
      {/* Hero: a painted wall sundial */}
      <section className="hero">
        <FrescoScene className="absolute inset-0 h-full w-full" />
        <div className="hero-content mx-auto max-w-5xl px-5 text-center">
          <h1 className="fresco-text rise text-[2.1rem] font-bold leading-[1.12] tracking-[0.02em] md:text-6xl">
            Your wallet, in <span className="plate whitespace-nowrap">plain English</span>
          </h1>
          <p className="fresco-text serif rise mx-auto mt-4 max-w-2xl text-xl leading-snug md:text-2xl" style={{ animationDelay: ".08s" }}>
            A crew of AI agents for {CHAIN_NAME}. They research, swap and pay. Nothing moves until you approve it in your own wallet.
          </p>
          <div className="rise mt-7 flex flex-wrap justify-center gap-3" style={{ animationDelay: ".16s" }}>
            <Link href="/app" className="btn btn-clay !px-6 !py-3.5 text-base">Start talking <ArrowRight size={18} /></Link>
            <a href={TOKEN_BUY_URL} target="_blank" rel="noreferrer" className="btn btn-sun !px-6 !py-3.5 text-base">Buy ${TOKEN_SYMBOL}</a>
            <Link href="/agents" className="btn btn-ink !px-6 !py-3.5 text-base">Meet the crew</Link>
          </div>
          <div className="rise mt-4 flex justify-center" style={{ animationDelay: ".2s" }}><TokenCA /></div>
        </div>
      </section>

      <div className="fresco-rule" />
      <LivePrices />

      {/* See it work */}
      <section className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-24 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <SectionHead kicker="How it works" title="Three steps. No jargon." sub="Ask the way you'd ask a friend who knows Solana. Sundial does the legwork and hands you a card to sign." />
          <ol className="mt-10 space-y-7">
            {[
              { n: "I", t: "Connect your wallet", d: "Phantom, Solflare, Backpack, or any Wallet Standard wallet. Sundial never holds your keys or funds." },
              { n: "II", t: "Ask in your own words", d: "“Buy 20 USDC of JUP.” “Pay these five addresses 10 USDC each.” “Is this token safe?” Mention @courier or @warden to pick a specialist." },
              { n: "III", t: "Approve, or don't", d: "Every action arrives as a card with exact numbers. Your wallet simulates it and asks you to sign. Nothing happens otherwise." },
            ].map((s) => (
              <li key={s.n} className="flex gap-5">
                <span className="display flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-gold/50 bg-sun-soft text-lg font-bold text-ochre shadow-[var(--shadow-sm)]">{s.n}</span>
                <div><div className="display text-lg">{s.t}</div><p className="mt-1 leading-relaxed text-ink-2">{s.d}</p></div>
              </li>
            ))}
          </ol>
        </div>

        <div className="relative">
          <div className="absolute -right-4 -top-10 float hidden md:block"><SundialMark size={84} spin /></div>
          <div className="card relative p-5 shadow-[var(--shadow-lg)]">
            <div className="mb-4 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold"><span className={`flex h-7 w-7 items-center justify-center rounded-lg ${HUE_BG.clay}`}>◐</span> Sundial</span>
              <span className="flex items-center gap-1.5 text-xs text-ink-3"><span className="live-dot" /> {CHAIN_NAME}</span>
            </div>
            <div className="space-y-3 text-[15px]">
              <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[#f7ecd6]">Check my delegations, then swap 2 SOL to USDC.</div>
              <div className="w-fit max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-paper px-4 py-2.5">
                <div className="mb-2 flex flex-wrap gap-1.5"><span className="tag !bg-card"><Check size={11} className="text-ok" /> check_delegations</span><span className="tag !bg-card"><Check size={11} className="text-ok" /> swap_quote</span><span className="tag !bg-card"><Check size={11} className="text-ok" /> prepare_swap</span></div>
                No delegations found. 2 SOL gets you about <b>114.4 USDC</b> with 0.01% impact via Jupiter. Swap is ready below.
              </div>
              <div className="overflow-hidden rounded-2xl border border-clay/35 bg-card">
                <div className="border-b border-line-soft bg-paper/60 px-4 py-2.5"><div className="kicker">Waiting for your approval</div><div className="display text-lg">Swap 2 SOL → USDC</div></div>
                <div className="mono grid grid-cols-2 gap-y-1 px-4 py-2.5 text-xs text-ink-2"><span>Minimum received</span><span className="text-right">113.8 USDC</span><span>Slippage</span><span className="text-right">0.50%</span></div>
                <div className="flex gap-2 border-t border-line-soft px-4 py-2.5"><span className="btn btn-clay btn-sm">Approve in wallet</span><span className="btn btn-sm">Not now</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Crew */}
      <section className="border-y border-line bg-card/50">
        <div className="mx-auto max-w-7xl px-5 py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHead kicker="The crew" title="Five agents, one conversation" />
            <Link href="/workshop" className="btn btn-sm"><Wrench size={15} /> Or build your own</Link>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {BUILT_IN_AGENTS.map((a) => (
              <Link href={`/app?agent=${a.id}`} key={a.id} className="card group p-5 transition hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]">
                <div className={`flex h-12 w-12 items-center justify-center rounded-full text-xl shadow-[var(--shadow-sm)] ring-4 ring-sun-soft ${HUE_BG[a.hue]}`}>{a.glyph}</div>
                <div className="display mt-4 text-xl">{a.name}</div>
                <div className="kicker mt-1">{a.role.split("·")[0]}</div>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">{a.blurb}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-5 py-24">
        <SectionHead kicker="Capabilities" title="Everything your wallet can do, by conversation" center />
        <div className="ornament mx-auto mt-6 max-w-md">☉</div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { i: Search, t: "Token research", d: "Holders, liquidity, mint and freeze authority, holder concentration, age, and plain-language risk flags before you buy." },
            { i: Repeat, t: "Jupiter swaps", d: "Best price across every major Solana DEX in a single transaction, with slippage and price impact up front." },
            { i: Send, t: "Send & batch payouts", d: "SOL or any SPL token to one address, or up to 20 at once, packed into as few transactions as fit." },
            { i: Recycle, t: "Reclaim rent", d: "Close empty token accounts and get back the ≈0.002 SOL locked in each one." },
            { i: ShieldAlert, t: "Delegation checkups", d: "See which addresses can move your tokens and revoke the ones you don't need." },
            { i: Gauge, t: "Network tools", d: "Live TPS, priority fees, tx cost in dollars, lamport converter, transaction decoder, and token-account finder." },
            { i: Wrench, t: "Agent Workshop", d: "Write your own agent: give it instructions, choose its tools, and let it hand off to others." },
            { i: Users, t: "Any Solana wallet", d: "Phantom, Solflare, Backpack, Glow, OKX, and anything that speaks the Wallet Standard." },
            { i: Plug, t: "Developer API & MCP", d: "Plug Sundial's tools into Claude Desktop, Cursor, or your own code with an API key." },
          ].map((f) => (
            <div key={f.t} className="card-soft p-6 transition hover:bg-card hover:shadow-[var(--shadow)]">
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/40 bg-sun-soft text-ochre"><f.i size={18} /></span>
              <div className="display mt-4 text-lg">{f.t}</div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section className="mx-auto max-w-7xl px-5 pb-24">
        <div className="card relative grid gap-10 overflow-hidden p-8 md:grid-cols-[1.2fr_1fr] md:p-12">
          <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-sun opacity-60 blur-3xl" />
          <div className="relative">
            <span className="sticker">Simple pricing</span>
            <h2 className="mt-4 text-3xl md:text-4xl">Pay for what you use, with Rays.</h2>
            <p className="serif mt-3 text-xl leading-relaxed text-ink-2">One Ray costs one dollar and covers about 100 messages. Top up from 10 Rays with SOL or USDC. Rays last a year, and the oldest are spent first.</p>
            <Link href="/rays" className="btn btn-clay mt-6"><Sparkles size={16} /> See my Rays</Link>
          </div>
          <ul className="relative space-y-3 self-center">
            {[["Messages", "0.01 Ray each"], ["Prepared swap", "DEX fee only"], ["Prepared transfer", `${BASE_FEE_NATIVE} SOL`], ["Research, portfolio & utilities", "Included"], ["Welcome gift", "5 Rays free"]].map(([k, v]) => (
              <li key={k} className="flex items-center justify-between border-b border-line-soft pb-3"><span className="font-medium">{k}</span><span className="mono text-sm text-ink-2">{v}</span></li>
            ))}
          </ul>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-sm text-ink-2">
          <span className="flex items-center gap-1.5"><ShieldCheck size={16} className="text-clay" /> Non-custodial</span>
          <span className="flex items-center gap-1.5"><Sparkles size={16} className="text-clay" /> 5 free Rays to start</span>
          <span className="flex items-center gap-1.5"><Plug size={16} className="text-clay" /> Phantom, Solflare, Backpack…</span>
          <XLink className="font-medium text-ink hover:text-clay" label />
        </div>
      </section>

      <footer className="border-t border-line bg-card/50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-ink-2">
          <span className="flex items-center gap-3"><SundialMark size={26} /> <span><span className="display tracking-[0.14em] text-ink">SUNDIAL</span><span className="serif block italic text-ink-3">{MOTTO}: nothing moves unless you approve.</span></span></span>
          <span className="flex gap-5"><Link href="/guide" className="hover:text-ink">Guide</Link><Link href="/utilities" className="hover:text-ink">Utilities</Link><Link href="/developers" className="hover:text-ink">Developers</Link><Link href="/markets" className="hover:text-ink">Markets</Link><Link href="/burns" className="hover:text-ink">Burns</Link><a href={TOKEN_CHART_URL} target="_blank" rel="noreferrer" className="hover:text-ink">Chart</a><XLink className="hover:text-ink" label /></span>
        </div>
      </footer>
    </div>
  );
}
