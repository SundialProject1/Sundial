/**
 * Offline intent router: used when no ANTHROPIC_API_KEY is configured.
 * It maps plain-English requests onto the same tools the LLM would call.
 */
import { runTool, type ToolContext, type ToolResult } from "./tools";

export type OfflineStep = { tool: string; input: Record<string, unknown> };

/** Base58 wallet / mint address (32–44 chars). */
const ADDR = "([1-9A-HJ-NP-Za-km-z]{32,44})";
/** Base58 transaction signature (~88 chars). */
const SIG = /(?:^|\s)([1-9A-HJ-NP-Za-km-z]{80,90})(?:\s|$)/;
const TOK = "([A-Za-z0-9$]+|[1-9A-HJ-NP-Za-km-z]{32,44})";

export function planOffline(text: string, allowedTools: string[]): { steps: OfflineStep[]; reply: (r: ToolResult[]) => string } | null {
  const t = text.trim();
  const lower = t.toLowerCase();
  const allow = (n: string) => allowedTools.includes(n);
  const num = (s: string) => parseFloat(s.replace(/,/g, ""));
  const one = (tool: string, input: Record<string, unknown>) => ({ steps: [{ tool, input }], reply: (r: ToolResult[]) => r[0].text });

  // signature → explain
  let m = t.match(SIG);
  if (m && allow("explain_transaction")) return one("explain_transaction", { signature: m[1] });

  const addrs = (t.match(new RegExp(`(?:^|[\\s,])${ADDR}(?=$|[\\s,])`, "g")) ?? []).map((a) => a.replace(/^[\s,]/, ""));
  // batch send: "send 5 USDC to A, B, C" or "send 0.1 SOL each to A B"
  m = t.match(/(?:send|pay|transfer)\s+([\d.,]+)\s*([A-Za-z0-9$]+)?\s+(?:each\s+)?to\s+/i);
  if (m && addrs.length > 1 && allow("prepare_batch_transfer")) {
    const [, amt, tok] = m;
    return one("prepare_batch_transfer", { token: tok && !/^(to|each)$/i.test(tok) ? tok : "SOL", recipients: addrs.map((a) => ({ to: a, amount: num(amt) })) });
  }
  // send/transfer
  m = t.match(new RegExp(`(?:send|transfer|pay)\\s+([\\d.,]+)\\s*([A-Za-z0-9$]+)?\\s+(?:to|→)\\s+${ADDR}`, "i"));
  if (m && allow("prepare_transfer")) {
    const [, amt, tok, to] = m;
    return one("prepare_transfer", { amount: num(amt), token: tok && tok !== "to" ? tok : "SOL", to });
  }
  // wrap / unwrap
  m = lower.match(/\bunwrap\b/);
  if (m && allow("prepare_wrap")) return one("prepare_wrap", { direction: "unwrap" });
  m = lower.match(/\bwrap\s+([\d.,]+)/);
  if (m && allow("prepare_wrap")) return one("prepare_wrap", { direction: "wrap", amount: num(m[1]) });
  // wallet report card
  if (/(report card|grade|score|rate)\b.*\bwallet|\bwallet\b.*(report card|grade|score|health)|^\s*report card/.test(lower) && allow("wallet_report")) {
    const addr = t.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)?.[0];
    return one("wallet_report", addr ? { address: addr } : {});
  }
  // rent / delegations
  if (/(reclaim|recover|close).*(rent|empty|accounts?)/.test(lower) && allow("prepare_close_empty")) return one("prepare_close_empty", {});
  m = t.match(/revoke(?:\s+(?:all|everything|delegations?))?(?:\s+(?:on|for)?\s*\$?([A-Za-z0-9]+))?/i);
  if (/\brevoke\b/i.test(t) && allow("prepare_revoke")) return one("prepare_revoke", m?.[1] && !/^(all|delegations?|everything)$/i.test(m[1]) ? { token: m[1] } : {});
  if (/(delegat|approval|allowance|security check|checkup)/.test(lower) && allow("check_delegations")) {
    const tk = t.match(/(?:for|of|on)\s+\$?([A-Za-z0-9]+)\s*$/i);
    return one("check_delegations", tk ? { token: tk[1] } : {});
  }
  // network
  if (/\b(gas|fees? right now|network|priority fee|tps|slot|rpc|faucet|transaction cost|cost right now)\b/.test(lower) && allow("network_info")) return one("network_info", {});
  // swap / buy / sell
  // limit orders: conditional buys/sells must never become instant swaps
  if (/\b(if|when|once)\b.*\b(drops?|dips?|falls?|hits?|reach(es)?|goes|rises?|pumps?)\b|\blimit (buy|sell|order)|\btake profit\b|\bsnipe\b/.test(lower)) {
    if (/\b(cancel|close)\b/.test(lower) && allow("prepare_cancel_limit_order")) return one("prepare_cancel_limit_order", {});
    if (/\b(my|open|show|list)\b.*\borders?\b/.test(lower) && allow("list_limit_orders")) return one("list_limit_orders", {});
    const side = /\b(sell|take profit)\b/.test(lower) ? "sell" : "buy";
    const amt = t.match(/([\d.,]+)\s*(sol|usdc)?/i);
    const tok = t.match(new RegExp(`(?:of|buy|sell|snipe)\\s+(?:[\\d.,]+\\s*(?:sol|usdc)?\\s*(?:of\\s+)?)?${TOK}`, "i"));
    const pct = t.match(/([\d.]+)\s*%/);
    const price = t.match(/\$\s*([\d.]+)/);
    if (allow("prepare_limit_order") && amt && tok && (pct || price)) {
      const args: Record<string, unknown> = { side, token: tok[1], amount: num(amt[1]) };
      if (amt[2] && side === "buy") args.pay_with = amt[2].toUpperCase();
      if (price) args.price_usd = Number(price[1]); else args.change_pct = (side === "buy" ? -1 : 1) * Number(pct![1]);
      return one("prepare_limit_order", args);
    }
    return null;
  }
  if (/\b(my|open|show|list)\b.*\blimit orders?\b/.test(lower) && allow("list_limit_orders")) return one("list_limit_orders", {});
  if (/\bcancel\b.*\b(limit )?orders?\b/.test(lower) && allow("prepare_cancel_limit_order")) return one("prepare_cancel_limit_order", {});
  m = t.match(new RegExp(`(?:swap|convert|trade)\\s+([\\d.,]+)\\s*${TOK}\\s+(?:to|for|into|→)\\s+${TOK}`, "i"));
  if (m && (allow("prepare_swap") || allow("swap_quote"))) {
    const [, amt, from, to] = m;
    const quoteOnly = /quote|how much|estimate/.test(lower) || !allow("prepare_swap");
    return one(quoteOnly ? "swap_quote" : "prepare_swap", { input_token: from, output_token: to, amount: num(amt) });
  }
  m = t.match(new RegExp(`buy\\s+([\\d.,]+)\\s*(?:(usdc|usd|sol|\\$)\\s*(?:of|worth of)?\\s*)?${TOK}`, "i"));
  if (m && allow("prepare_swap")) {
    const [, amt, unit, tok] = m;
    const pay = unit && /sol/i.test(unit) ? "SOL" : unit ? "USDC" : "SOL";
    return one("prepare_swap", { input_token: pay, output_token: tok, amount: num(amt) });
  }
  m = t.match(new RegExp(`sell\\s+([\\d.,]+)\\s*${TOK}(?:\\s+(?:to|for|into)\\s+${TOK})?`, "i"));
  if (m && allow("prepare_swap")) {
    const [, amt, tok, to] = m;
    return one("prepare_swap", { input_token: tok, output_token: to || "SOL", amount: num(amt) });
  }
  m = t.match(new RegExp(`quote\\s+([\\d.,]+)\\s*${TOK}\\s+(?:to|for|into|→)\\s+${TOK}`, "i"));
  if (m && allow("swap_quote")) return one("swap_quote", { input_token: m[2], output_token: m[3], amount: num(m[1]) });
  // address lookup
  m = t.match(new RegExp(`(?:who is|what is|look ?up|lookup|check|inspect)\\s+${ADDR}`, "i"));
  if (m && allow("address_info")) return one("address_info", { address: m[1] });
  if (addrs.length === 1 && t === addrs[0] && allow("address_info")) return one("address_info", { address: addrs[0] });
  // portfolio
  if (/(net worth|portfolio|holdings|balance|what.*(do i|i) (have|hold|own)|my wallet|in my wallet)/.test(lower) && allow("get_portfolio")) return one("get_portfolio", {});
  if (/(recent|history|activity|transactions|txs?)/.test(lower) && !/sol.*(month|week|history)/.test(lower) && allow("recent_activity")) return one("recent_activity", { limit: 10 });
  // top tokens
  if (/(trending|top tokens|what.?s hot|movers|popular|biggest|most traded)/.test(lower) && allow("top_tokens")) {
    const sort = /trending|hot|movers/.test(lower) ? "trending" : /volume|traded/.test(lower) ? "volume" : "top";
    return one("top_tokens", { sort, limit: 10 });
  }
  // SOL history
  if (/\bsol\b.*(month|week|30 ?days|7 ?days|history|done)/.test(lower) && allow("sol_price_history")) {
    const days = /week|7/.test(lower) ? 7 : /90/.test(lower) ? 90 : 30;
    return one("sol_price_history", { days });
  }
  // report
  m = t.match(/(?:report|research|analy[sz]e|is\s+\S+\s+safe|about)\s+(?:on\s+)?\$?([A-Za-z0-9]{2,44})/i);
  if (m && allow("token_report") && !/price/.test(lower)) return one("token_report", { token: m[1] });
  // price
  m = t.match(/price(?:s)?\s+(?:of|for)?\s*\$?([A-Za-z0-9 ,]+)\??$/i) || t.match(/^\$?([A-Za-z0-9]{2,10})\s+price\??$/i) || t.match(/how much is\s+\$?([A-Za-z0-9]{2,10})/i);
  if (m && allow("get_prices")) {
    const toks = m[1].split(/[ ,]+/).filter((x) => x && !/^(and|the)$/i.test(x));
    return one("get_prices", { tokens: toks });
  }
  m = t.match(/(?:search|find|look ?up)\s+(?:for\s+)?(?:token\s+)?(.+)/i);
  if (m && allow("search_tokens")) return one("search_tokens", { query: m[1] });
  return null;
}

export async function runOffline(text: string, allowedTools: string[], ctx: ToolContext) {
  const plan = planOffline(text, allowedTools);
  if (!plan) return null;
  const results: ToolResult[] = [];
  for (const s of plan.steps) results.push(await runTool(s.tool, s.input, ctx));
  return { plan, results, reply: plan.reply(results) };
}

export const OFFLINE_HELP = `I'm running in built-in mode (no model key configured), so I understand a fixed set of phrases:
- “what's in my wallet” / “net worth” / “recent transactions”
- “price of SOL” / “JUP price” / “how has SOL done this month”
- “top tokens” / “trending” / “most traded” / “report on <token or mint>” / “search BONK”
- “swap 0.1 SOL to USDC” / “quote 10 USDC to SOL” / “buy 5 USDC of JUP” / “sell 100 BONK”
- “wrap 1” / “unwrap”
- “send 0.01 SOL to <address>” / “send 5 USDC each to <address> <address> <address>”
- “network status” / “look up <address>” / paste a transaction signature to explain it
- “check delegations” / “revoke all” / “reclaim rent”`;
