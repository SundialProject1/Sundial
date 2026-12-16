export const APP_NAME = "Sundial";
export const TAGLINE = "Your Solana wallet, in plain English.";

// ───────────── network ─────────────
/** Solana mainnet-beta by default. Devnet works for reads, sends and wraps; swaps and market data are mainnet-only. */
export const NETWORK: "mainnet" | "devnet" = process.env.NEXT_PUBLIC_NETWORK === "devnet" ? "devnet" : "mainnet";
export const IS_MAINNET = NETWORK === "mainnet";

export const CHAIN_NAME = IS_MAINNET ? "Solana" : "Solana Devnet";
/** Wallet Standard chain id. */
export const CHAIN_ID = IS_MAINNET ? "solana:mainnet" : "solana:devnet";
export const NATIVE_SYMBOL = "SOL";
export const NATIVE_NAME = "Solana";
export const NATIVE_DECIMALS = 9;
export const LAMPORTS_PER_SOL = 1_000_000_000;

/** Public RPC used when nothing else is set. It is rate-limited: set RPC_URL (Helius, Triton, QuickNode…) for real use. */
export const PUBLIC_RPC = IS_MAINNET ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com";
/** Server-side RPC endpoints, tried in order. The browser talks to the server's /api/rpc proxy, so keyed URLs stay private. */
export const SERVER_RPC_URLS = [process.env.RPC_URL, process.env.NEXT_PUBLIC_RPC_URL, PUBLIC_RPC].filter((u, i, a): u is string => !!u && a.indexOf(u) === i);

const clusterQ = IS_MAINNET ? "" : "?cluster=devnet";
export const EXPLORER_BASE = "https://solscan.io";
export const EXPLORER = (sig: string) => `${EXPLORER_BASE}/tx/${sig}${clusterQ}`;
export const EXPLORER_ACCOUNT = (a: string) => `${EXPLORER_BASE}/account/${a}${clusterQ}`;
export const EXPLORER_TOKEN = (a: string) => `${EXPLORER_BASE}/token/${a}${clusterQ}`;
export const EXPLORER_NAME = "Solscan";

export const FAUCET_URL = IS_MAINNET ? null : "https://faucet.solana.com";

// ───────────── tokens ─────────────
/** Native SOL is addressed by the wrapped-SOL mint, as Jupiter does. */
export const NATIVE = "So11111111111111111111111111111111111111112";
export const WSOL_MINT = NATIVE;
export const USDC_MINT = IS_MAINNET ? "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" : "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

export const isBase58Address = (v?: string | null): v is string => !!v && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
const envAddr = (v?: string) => (isBase58Address(v) ? v : null);

export type ListedToken = { address: string; symbol: string; name: string; decimals: number; icon?: string };
/** Optional extra tokens: NEXT_PUBLIC_TOKEN_LIST='[{"address":"<mint>","symbol":"BONK","name":"Bonk","decimals":5}]' */
export const TOKEN_LIST: ListedToken[] = (() => {
  try {
    const raw = JSON.parse(process.env.NEXT_PUBLIC_TOKEN_LIST || "[]") as ListedToken[];
    return raw.filter((t) => envAddr(t.address) && t.symbol && Number.isInteger(t.decimals));
  } catch { return []; }
})();

export const STABLE_SYMBOLS = new Set(["USDC", "USDT", "PYUSD", "USDS", "USDE", "USDG", "FDUSD", "DAI", "USD1", "USDY", "EURC"]);
/** Fallback when Jupiter's "lst" tag is missing. */
export const isLstSymbol = (s: string) => /^(m|jito|b|jup|bb|h|st|ds|hub|bonk|pico|v|lst|dsol|edge|strong)sol$/i.test(s) || s.toUpperCase() === "INF";

export const NATIVE_ICON = "https://static.datapi.jup.ag/token-icons/79a96c7b893fd899512411dd07a8adf6f9e26dd135989f51d46ddb50f0b8bb6c.webp";
export const COINGECKO_ID = "solana";

/** Swaps are routed through Jupiter (aggregates every major Solana DEX). Mainnet only. */
export const DEX_NAME = "Jupiter";
export const SWAPS_ENABLED = IS_MAINNET;
export const JUP_API = (process.env.JUPITER_API_URL || "https://lite-api.jup.ag").replace(/\/$/, "");

// ───────────── Rays & fees ─────────────
/** Rays (credits). 1 Ray = $1. One message costs 0.01 Ray (≈100 messages per Ray). */
export const RAY_USD = 1;
export const RAY_MIN_TOPUP = 10;
export const RAY_PER_MESSAGE = 0.01;
export const RAY_EXPIRY_DAYS = 365;
export const RAY_WELCOME_GRANT = 5; // free Rays for every new wallet
export const TREASURY = envAddr(process.env.NEXT_PUBLIC_TREASURY_ADDRESS) ?? "";

/** Service fee on agent-built transfers, in SOL. Added as an extra instruction in the same transaction. */
export const BASE_FEE_NATIVE = Number(process.env.NEXT_PUBLIC_TRANSFER_FEE ?? "0.0005");
export const FEE_RECIPIENT = envAddr(process.env.NEXT_PUBLIC_FEE_ADDRESS) ?? TREASURY;

/** Official X (Twitter) account. */
export const X_HANDLE = "SundialSol";
export const X_URL = `https://x.com/${X_HANDLE}`;

/** $SUNDIAL token (Meteora DBC, launched Dec 15, 2026). */
export const TOKEN_SYMBOL = "SUNDIAL";
export const TOKEN_CA = "m4kTtLdsUL3PNzFMChkggtAUWMpEcQvekUfns53sund";
export const TOKEN_BUY_URL = `https://jup.ag/swap/SOL-${TOKEN_CA}`;
export const TOKEN_CHART_URL = `https://dexscreener.com/solana/${TOKEN_CA}`;

/** Buyback & burn: the wallet that collects $SUNDIAL fees, buys $SUNDIAL back and burns it. */
export const BUYBACK_WALLET = "3P4cEQmv2wWwLtuzU6UCev6tHb1GL55mhtR1yEK4RxgT";
/** Share of collected revenue that goes to buyback & burn, in percent. */
export const BUYBACK_SHARE = 50;
/** Memo written into every buyback transaction, so the ledger can tell buybacks from other burns. */
export const BUYBACK_MEMO = "SUNDIAL_BUYBACK_BURN";
export const TOKEN_INITIAL_SUPPLY = 1_000_000_000;
export const TOKEN_DECIMALS = 6;
