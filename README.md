<p align="center">
  <img src="public/og.jpg" alt="Sundial: your Solana wallet, in plain English" width="100%">
</p>

<h1 align="center">☀ Sundial</h1>

<p align="center">
  <b>Your Solana wallet, in plain English.</b><br>
  AI agents that research, swap, send and clean up your wallet. You approve every move.
</p>

<p align="center">
  <a href="https://www.sundial-sol.com"><b>🌐 sundial-sol.com</b></a> &nbsp;·&nbsp;
  <a href="https://x.com/SundialSol"><b>𝕏 @SundialSol</b></a> &nbsp;·&nbsp;
  <a href="https://dexscreener.com/solana/m4kTtLdsUL3PNzFMChkggtAUWMpEcQvekUfns53sund"><b>📈 $SUNDIAL chart</b></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Solana-mainnet-14F195?logo=solana&logoColor=white" alt="Solana">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs" alt="Next.js">
  <img src="https://img.shields.io/badge/TypeScript-96%25-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/keys-never%20leave%20your%20wallet-c98a2e" alt="Non-custodial">
</p>

---

## What is Sundial?

Using crypto shouldn't mean juggling six tabs, reading hex and praying the contract address is real. With Sundial you **just say what you want**:

```
you      › is this token a rug? 9xQe…pump
compass  › ⚠ Top 10 wallets hold 71%. Liquidity is unlocked. I'd skip this one.

you      › ok, swap 1 SOL to USDC
courier  › Ready for your seal: 1 SOL → ≈ 56.01 USDC via Jupiter. Approve in your wallet.
```

Sundial checks the chain, builds the transaction and explains it in one sentence. **Nothing moves until you sign it in your own wallet.**

## Meet the crew

| | Agent | What it does |
|---|---|---|
| ◐ | **Sundial** | The concierge. Ask anything; it handles it or hands you to a specialist. |
| ✦ | **Compass** | Research. Token reports with liquidity, holders, mint/freeze authority and a clear *healthy / speculative / avoid* verdict. |
| ➶ | **Courier** | Trades. Jupiter swaps, SOL ⇄ wSOL wraps, single sends and batch payouts to up to 20 wallets. |
| ▤ | **Ledger** | Portfolio. Balances, USD values, net worth and recent activity explained. |
| ⛨ | **Warden** | Safety. Finds token delegations to revoke and empty accounts to close, so you get your rent SOL back. |

You can also build your own agents in the **Workshop**: pick their instructions, tools and hand-offs.

## Things you can say

- *"What's in my wallet?"*
- *"Is this token legit?"* (paste a mint)
- *"Swap half my USDC to SOL"*
- *"Send 0.5 SOL to each of these 10 wallets"*
- *"Who has permission to move my tokens?"*
- *"Close my empty accounts and give me my SOL back"*
- *"Explain this transaction"* (paste a signature)
- *"What's trending on Solana right now?"*

## Safety first

- 🔐 **Non-custodial.** Sundial never sees or stores your private key. Transactions are prepared **unsigned** on the server and signed in *your* wallet (Phantom, Solflare, Backpack or any Wallet Standard wallet).
- 👁 **Read before you sign.** Every action is restated in plain English with amounts, recipients and how many wallet prompts to expect.
- 🧮 **No made-up numbers.** Prices and balances only come from on-chain data and Jupiter. If a source fails, the agent says so.
- 🚩 **Rug radar.** Before swapping into an unfamiliar token, Sundial runs a token report and flags active mint/freeze authority, thin liquidity, concentrated holders and very new tokens.

## Run it yourself

```bash
git clone https://github.com/SundialProject1/Sundial.git
cd Sundial
bun install                    # or: npm install
cp .env.example .env.local     # then add one AI key (see below)
bun dev                        # → http://localhost:3000
```

**AI key:** add a free `GEMINI_API_KEY` from [aistudio.google.com](https://aistudio.google.com), or an `ANTHROPIC_API_KEY`. Without either, Sundial still runs in a built-in mode with a phrase-based router.

**RPC (recommended):** set `RPC_URL` to a Helius, Triton or QuickNode endpoint. The public endpoint is rate-limited. The browser talks through `/api/rpc`, so a keyed URL stays private.

It defaults to **mainnet-beta**. Set `NEXT_PUBLIC_NETWORK=devnet` for devnet (reads, sends and wraps; no swaps or market data).

> ⚠️ Never commit `.env.local`. It's already in `.gitignore`.

## Under the hood

- **Next.js 16** (App Router) + **React 19** + Tailwind 4
- **@solana/web3.js** + **@solana/spl-token**: v0 transactions with compute-budget and live priority fees. Supports SPL Token and Token-2022.
- **Wallet Standard** for wallet discovery and signing. It swaps in a fresh blockhash right before signing, so prepared actions never go stale.
- **Jupiter** for token search, audits, prices and swap routing. **CoinGecko** for SOL history.
- **MCP endpoint** at `/api/mcp` and developer API keys, so other AI apps can use Sundial's tools.

<details>
<summary><b>All pages</b></summary>

| Route | What it does |
|---|---|
| `/app` | Chat with agents, @mention to switch, approve actions inline |
| `/agents` · `/workshop` | Built-in agents; build or remix your own |
| `/markets` · `/markets/[mint]` | Top, most-traded and trending tokens; token reports with risk flags |
| `/swap` | Jupiter swap |
| `/wallet` · `/account/[address]` | Portfolio, receive, send, wrap, reclaim rent, activity |
| `/utilities` | Network health, delegation checker, rent reclaimer, address inspector, tx decoder and more |
| `/rays` | Credits: balance, top-up in SOL or USDC, usage |
| `/history` | All conversations and actions |
| `/developers` | API keys and MCP endpoint |
| `/tx/[signature]` | Transaction viewer with balance changes |
| `/guide` · `/settings` | Docs and preferences |

</details>

<details>
<summary><b>Agent tools</b></summary>

`get_prices` · `search_tokens` · `top_tokens` · `token_report` · `get_portfolio` · `recent_activity` · `swap_quote` · `prepare_swap` · `prepare_transfer` · `prepare_batch_transfer` · `prepare_wrap` · `check_delegations` · `prepare_revoke` · `prepare_close_empty` · `network_info` · `address_info` · `explain_transaction` · `sol_price_history`

</details>

## $SUNDIAL

The community token of the project, live on Solana.

```
CA: m4kTtLdsUL3PNzFMChkggtAUWMpEcQvekUfns53sund
```

[Chart on DexScreener](https://dexscreener.com/solana/m4kTtLdsUL3PNzFMChkggtAUWMpEcQvekUfns53sund) · [Buy on Jupiter](https://jup.ag/swap/SOL-m4kTtLdsUL3PNzFMChkggtAUWMpEcQvekUfns53sund)

> Always check the contract address. The only official CA ends in **…sund**. Nothing here is financial advice.

## Contributing

Issues and pull requests are welcome. Found a bug or have an idea for a new agent? [Open an issue](https://github.com/SundialProject1/Sundial/issues).

---

<p align="center">
  <b>Nothing moves without your seal.</b> ☀<br>
  <a href="https://www.sundial-sol.com">sundial-sol.com</a> · <a href="https://x.com/SundialSol">@SundialSol</a>
</p>
