/**
 * Wallet Report Card grading. Shared by the /utilities page and the `wallet_report`
 * tool (chat, REST and MCP), so every surface gives the same grade.
 */
import type { Portfolio } from "./chain";
import { fmtNum } from "./format";

export type ReportDelegation = { delegate: string; symbol: string; unlimited: boolean };
export type GradeCheck = { id: "delegations" | "rent" | "spam" | "gas"; ok: boolean; label: string; detail: string; fix?: { tool: string; label: string; done: string } };
export type WalletReport = { address: string; score: number; grade: string; checks: GradeCheck[]; netUsd: number; assets: number; reclaimableSol: number };

const RENT = 0.00203928;
export const gradeOf = (score: number) => (score >= 100 ? "A+" : score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F");

export function buildReport(p: Portfolio, dels: ReportDelegation[]): WalletReport {
  let score = 100;
  const checks: GradeCheck[] = [];
  const unlimited = dels.filter((d) => d.unlimited).length;
  score -= Math.min(50, unlimited * 25 + (dels.length - unlimited) * 10);
  checks.push(dels.length
    ? { id: "delegations", ok: false, label: `${dels.length} open delegation${dels.length > 1 ? "s" : ""}`, detail: unlimited ? `${unlimited} can move an entire token balance without asking you.` : "Another address may move some of your tokens.", fix: { tool: "prepare_revoke", label: "Revoke all", done: "Delegations revoked." } }
    : { id: "delegations", ok: true, label: "No delegations", detail: "Nobody else can move your tokens." });
  const empty = p.emptyAccounts;
  const reclaimableSol = empty * RENT;
  score -= Math.min(20, empty * 2);
  checks.push(empty
    ? { id: "rent", ok: false, label: `${empty} empty account${empty > 1 ? "s" : ""}`, detail: `≈${fmtNum(reclaimableSol)} SOL of rent is stuck in ${empty > 1 ? "them" : "it"}. You can get it back.`, fix: { tool: "prepare_close_empty", label: `Reclaim ${fmtNum(reclaimableSol)} SOL`, done: "Closed. Rent returned to your wallet." } }
    : { id: "rent", ok: true, label: "No empty accounts", detail: "No rent is stuck in old token accounts." });
  const spam = p.holdings.filter((h) => h.kind !== "native" && !h.verified && h.usdValue < 0.01).length;
  score -= Math.min(15, spam);
  checks.push(spam
    ? { id: "spam", ok: false, label: `${spam} spam or dust token${spam > 1 ? "s" : ""}`, detail: "Unverified tokens worth under a cent. Never click links in their names or try to sell them on unknown sites." }
    : { id: "spam", ok: true, label: "No spam tokens", detail: "Every token here is verified or has real value." });
  const lowGas = p.native < 0.01;
  if (lowGas) score -= 10;
  checks.push(lowGas
    ? { id: "gas", ok: false, label: "Low SOL for fees", detail: `Only ${fmtNum(p.native)} SOL. Keep at least 0.01 SOL so transactions don't fail.` }
    : { id: "gas", ok: true, label: "Enough SOL for fees", detail: `${fmtNum(p.native)} SOL covers thousands of transactions.` });
  score = Math.max(0, score);
  return { address: p.address, score, grade: gradeOf(score), checks, netUsd: p.totalUsd, assets: p.holdings.length, reclaimableSol };
}
