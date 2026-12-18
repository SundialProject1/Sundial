/** Client-safe list of tool names (no server imports). Keep in sync with tools.ts. */
export const TOOL_NAMES = [
  "get_prices", "search_tokens", "top_tokens", "token_report", "get_portfolio", "recent_activity",
  "swap_quote", "prepare_swap", "prepare_transfer", "prepare_batch_transfer", "prepare_wrap",
  "check_delegations", "prepare_revoke", "prepare_close_empty", "network_info", "address_info", "explain_transaction", "sol_price_history", "wallet_report",
] as const;
export const TOOL_LABELS: Record<string, { label: string; blurb: string; writes: boolean }> = {
  get_prices: { label: "Prices", blurb: "USD prices and 24h change", writes: false },
  search_tokens: { label: "Token search", blurb: "Find tokens by name, symbol, or mint", writes: false },
  top_tokens: { label: "Top tokens", blurb: "Top, most traded, or trending in 24h", writes: false },
  token_report: { label: "Token report", blurb: "Authorities, liquidity, holders, age, risk flags", writes: false },
  get_portfolio: { label: "Portfolio", blurb: "Holdings and net worth", writes: false },
  recent_activity: { label: "Activity", blurb: "Recent transactions", writes: false },
  swap_quote: { label: "Swap quote", blurb: "Jupiter quote, no transaction", writes: false },
  prepare_swap: { label: "Prepare swap", blurb: "Builds a Jupiter swap for you to approve", writes: true },
  prepare_transfer: { label: "Prepare transfer", blurb: "Builds a send for you to approve", writes: true },
  prepare_batch_transfer: { label: "Batch send", blurb: "Pay up to 20 addresses in one go", writes: true },
  prepare_wrap: { label: "Wrap / unwrap", blurb: "SOL ⇄ wSOL, always 1:1", writes: true },
  check_delegations: { label: "Check delegations", blurb: "Who may move your tokens", writes: false },
  prepare_revoke: { label: "Revoke", blurb: "Remove token delegations", writes: true },
  prepare_close_empty: { label: "Reclaim rent", blurb: "Close empty token accounts for SOL back", writes: true },
  network_info: { label: "Network", blurb: "Slot, TPS, priority fees, tx cost, RPC health", writes: false },
  address_info: { label: "Address lookup", blurb: "Wallet, program, mint, or token account", writes: false },
  explain_transaction: { label: "Explain tx", blurb: "What a transaction did, in plain words", writes: false },
  sol_price_history: { label: "SOL history", blurb: "Daily SOL prices", writes: false },
  wallet_report: { label: "Wallet report card", blurb: "Grade any wallet A+ to F, with fixes", writes: false },
};
