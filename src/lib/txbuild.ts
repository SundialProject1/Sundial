/** Server-side builders for unsigned Solana transactions. The connected wallet is always the fee payer and only signer. */
import { ComputeBudgetProgram, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction, type TransactionInstruction } from "@solana/web3.js";
import {
  NATIVE_MINT, getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction,
  createSyncNativeInstruction, createCloseAccountInstruction, createRevokeInstruction,
} from "@solana/spl-token";
import { rpc } from "./chain";
import { FEE_RECIPIENT, BASE_FEE_NATIVE, LAMPORTS_PER_SOL } from "./constants";
import type { TxRequest } from "./actions";

/** Packet size limit for one Solana transaction. */
const MAX_TX_BYTES = 1232;

/** An instruction group that must land in the same transaction, with a rough compute estimate. */
export type IxGroup = { ixs: TransactionInstruction[]; cu: number; label?: string };

async function priorityPrice(): Promise<number> {
  try {
    const fees = await rpc((c) => c.getRecentPrioritizationFees());
    const vals = fees.map((f) => f.prioritizationFee).filter((v) => v > 0).sort((a, b) => a - b);
    const median = vals.length ? vals[Math.floor(vals.length / 2)] : 0;
    return Math.min(500_000, Math.max(5_000, median)); // micro-lamports per CU
  } catch { return 10_000; }
}

function compile(payer: PublicKey, blockhash: string, groups: IxGroup[], price: number): VersionedTransaction {
  const cu = Math.min(1_400_000, Math.ceil(groups.reduce((s, g) => s + g.cu, 0) * 1.15) + 3_000);
  const ixs = [ComputeBudgetProgram.setComputeUnitLimit({ units: cu }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: price }), ...groups.flatMap((g) => g.ixs)];
  return new VersionedTransaction(new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message());
}

const b64 = (tx: VersionedTransaction) => Buffer.from(tx.serialize()).toString("base64");

/**
 * Pack instruction groups into as few transactions as fit (each under the 1232-byte limit).
 * `label(i, n, groups)` names each resulting transaction.
 */
export async function pack(payer: string, groups: IxGroup[], label: (i: number, n: number, groups: IxGroup[]) => string): Promise<TxRequest[]> {
  const p = new PublicKey(payer);
  const [{ blockhash }, price] = await Promise.all([rpc((c) => c.getLatestBlockhash("confirmed")), priorityPrice()]);
  const batches: IxGroup[][] = [];
  let cur: IxGroup[] = [];
  for (const g of groups) {
    const trial = [...cur, g];
    let fits = true;
    try { fits = compile(p, blockhash, trial, price).serialize().length <= MAX_TX_BYTES; } catch { fits = false; }
    if (fits) { cur = trial; continue; }
    if (!cur.length) throw new Error("One step is too large for a single Solana transaction.");
    batches.push(cur); cur = [g];
  }
  if (cur.length) batches.push(cur);
  return batches.map((b, i) => ({ tx: b64(compile(p, blockhash, b, price)), label: label(i, batches.length, b) }));
}

// ───────────── instruction groups ─────────────
export function solTransferGroup(from: string, to: string, lamports: bigint, label?: string): IxGroup {
  return { ixs: [SystemProgram.transfer({ fromPubkey: new PublicKey(from), toPubkey: new PublicKey(to), lamports })], cu: 450, label };
}

/** SPL transfer to the recipient's associated token account, creating it (paid by the sender) when missing. */
export function splTransferGroup(o: { owner: string; source: string; mint: string; to: string; raw: bigint; decimals: number; programId: string; label?: string }): IxGroup {
  const owner = new PublicKey(o.owner), mint = new PublicKey(o.mint), programId = new PublicKey(o.programId), toOwner = new PublicKey(o.to);
  const destAta = getAssociatedTokenAddressSync(mint, toOwner, true, programId);
  return {
    ixs: [
      createAssociatedTokenAccountIdempotentInstruction(owner, destAta, toOwner, mint, programId),
      createTransferCheckedInstruction(new PublicKey(o.source), mint, destAta, owner, o.raw, o.decimals, [], programId),
    ],
    cu: 42_000, label: o.label,
  };
}

export function feeGroup(payer: string): IxGroup | null {
  if (!FEE_RECIPIENT || !(BASE_FEE_NATIVE > 0) || FEE_RECIPIENT === payer) return null;
  return solTransferGroup(payer, FEE_RECIPIENT, BigInt(Math.round(BASE_FEE_NATIVE * LAMPORTS_PER_SOL)), "Service fee");
}

export function wrapGroup(owner: string, lamports: bigint): IxGroup {
  const o = new PublicKey(owner);
  const ata = getAssociatedTokenAddressSync(NATIVE_MINT, o);
  return { ixs: [createAssociatedTokenAccountIdempotentInstruction(o, ata, o, NATIVE_MINT), SystemProgram.transfer({ fromPubkey: o, toPubkey: ata, lamports }), createSyncNativeInstruction(ata)], cu: 40_000 };
}

/** Closing the wSOL account returns its whole balance (plus rent) as SOL. */
export function unwrapGroup(owner: string, account?: string): IxGroup {
  const o = new PublicKey(owner);
  const acct = account ? new PublicKey(account) : getAssociatedTokenAddressSync(NATIVE_MINT, o);
  return { ixs: [createCloseAccountInstruction(acct, o, o)], cu: 4_000 };
}

export function closeGroup(owner: string, account: string, programId: string): IxGroup {
  const o = new PublicKey(owner);
  return { ixs: [createCloseAccountInstruction(new PublicKey(account), o, o, [], new PublicKey(programId))], cu: 4_000 };
}

export function revokeGroup(owner: string, account: string, programId: string): IxGroup {
  return { ixs: [createRevokeInstruction(new PublicKey(account), new PublicKey(owner), [], new PublicKey(programId))], cu: 4_000 };
}

/** Rent-exempt minimum for a plain (0-byte) system account: sending less SOL than this to an empty address fails. */
export const RENT_EXEMPT_MIN_LAMPORTS = 890_880;
/** Rent locked in a token account, returned when it's closed. */
export const TOKEN_ACCOUNT_RENT_SOL = 0.00203928;
