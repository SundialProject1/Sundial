# Sundial for Solana

AI agents for your Solana wallet. Research tokens, swap through Jupiter, send to one address or twenty, check and revoke token delegations, reclaim rent from empty token accounts, and watch the network, all by talking in plain English. Every transaction is prepared server-side unsigned and approved in the user's own wallet (Phantom, Solflare, Backpack, or any Wallet Standard wallet).

## Run

```bash
bun install            # or npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY for full AI; set RPC_URL for a reliable RPC
bun dev
```

Defaults to **Solana mainnet-beta**. Set `NEXT_PUBLIC_NETWORK=devnet` for devnet (reads, sends, wraps; no swaps or market data).

## Stack

- `@solana/web3.js` + `@solana/spl-token` for RPC reads and building transactions (v0 messages with compute-budget instructions and a priority fee from recent fees). SPL Token and Token-2022 are both supported.
- Wallet Standard (`@wallet-standard/app`) for wallet discovery and signing. Before signing, the browser swaps in a fresh blockhash so prepared actions never go stale, then confirms through the server's `/api/rpc` proxy.
- Jupiter APIs for token search, top lists, audit data (mint/freeze authority, holder concentration, organic score), USD prices, and swap routing.
- CoinGecko for SOL price history; Solscan for explorer links.

## Pages

| Route | What it does |
|---|---|
| `/` | Landing page |
| `/app` | Chat with agents, @mention to switch, approve actions inline |
| `/agents` | Built-in agents (Sundial, Compass, Courier, Ledger, Warden) and custom ones |
| `/workshop` | Build or remix an agent: instructions, tools, handoffs |
| `/markets`, `/markets/[mint]` | Top, most-traded and trending tokens; token reports with risk flags |
| `/swap` | Jupiter swap |
| `/wallet`, `/account/[address]` | Portfolio, receive, send, wrap, reclaim rent, activity |
| `/utilities` | Network health, delegation checker, rent reclaimer, lamports converter, address inspector, transaction decoder, token-account finder, tx lookup |
| `/rays` | Credits: balance, top-up in SOL or USDC, usage |
| `/history` | All conversations and actions |
| `/developers` | API keys and MCP endpoint (`/api/mcp`) |
| `/tx/[signature]` | Transaction viewer with SOL and token balance changes |
| `/guide`, `/settings` | Docs and preferences |

## Agent tools

`get_prices`, `search_tokens`, `top_tokens`, `token_report`, `get_portfolio`, `recent_activity`, `swap_quote`, `prepare_swap`, `prepare_transfer`, `prepare_batch_transfer`, `prepare_wrap`, `check_delegations`, `prepare_revoke`, `prepare_close_empty`, `network_info`, `address_info`, `explain_transaction`, `sol_price_history`.
