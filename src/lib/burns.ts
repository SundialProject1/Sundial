/** The $SUNDIAL burn ledger, read straight from the chain: every burn by the buyback wallet, and the live supply. */
import { PublicKey, type ParsedTransactionWithMeta, type ParsedInstruction, type PartiallyDecodedInstruction } from "@solana/web3.js";
import { rpc } from "./chain";
import { BUYBACK_WALLET, BUYBACK_MEMO, TOKEN_CA, TOKEN_INITIAL_SUPPLY, TOKEN_DECIMALS, LAMPORTS_PER_SOL } from "./constants";

export type BurnEntry = {
  signature: string;
  timestamp: number | null;
  kind: "buyback" | "burn";
  tokensBurned: number;
  solSpent: number | null;   // SOL that went into the buyback (fee excluded); null for plain burns
};

export type BurnLedger = {
  wallet: string;
  mint: string;
  initialSupply: number;
  currentSupply: number;
  totalBurned: number;            // initial − current: every burn, by anyone
  buybackBurned: number;          // burned through buybacks
  buybackSol: number;             // SOL spent on buybacks
  buybacks: number;
  entries: BurnEntry[];
  updatedAt: number;
};

type AnyIx = ParsedInstruction | PartiallyDecodedInstruction;

function burnAmount(ix: AnyIx, mint: string, owner: string): number {
  if (!("parsed" in ix) || (ix.program !== "spl-token" && ix.program !== "spl-token-2022")) return 0;
  const p = ix.parsed as { type?: string; info?: Record<string, unknown> };
  if (p.type !== "burn" && p.type !== "burnChecked") return 0;
  const info = p.info ?? {};
  if (info.authority !== owner && info.multisigAuthority !== owner) return 0;
  if (info.mint && info.mint !== mint) return 0;
  const ta = info.tokenAmount as { uiAmount?: number } | undefined;
  if (ta?.uiAmount != null) return ta.uiAmount;
  return Number(info.amount ?? 0) / 10 ** TOKEN_DECIMALS;
}

function toEntry(tx: ParsedTransactionWithMeta, signature: string): BurnEntry | null {
  if (!tx.meta || tx.meta.err) return null;
  const all: AnyIx[] = [...tx.transaction.message.instructions, ...(tx.meta.innerInstructions ?? []).flatMap((i) => i.instructions)];
  const burned = all.reduce((s, ix) => s + burnAmount(ix, TOKEN_CA, BUYBACK_WALLET), 0);
  if (burned <= 0) return null;
  const isBuyback = (tx.meta.logMessages ?? []).some((l) => l.includes(BUYBACK_MEMO));
  let solSpent: number | null = null;
  if (isBuyback) {
    const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey.toBase58());
    const i = keys.indexOf(BUYBACK_WALLET);
    if (i >= 0) solSpent = Math.max(0, (tx.meta.preBalances[i] - tx.meta.postBalances[i] - tx.meta.fee) / LAMPORTS_PER_SOL);
  }
  return { signature, timestamp: tx.blockTime ?? null, kind: isBuyback ? "buyback" : "burn", tokensBurned: burned, solSpent };
}

let cache: { at: number; data: BurnLedger } | null = null;
const TTL = 5 * 60_000;

export async function getBurnLedger(): Promise<BurnLedger> {
  if (cache && Date.now() - cache.at < TTL) return cache.data;
  const mint = new PublicKey(TOKEN_CA), owner = new PublicKey(BUYBACK_WALLET);
  const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
  const [ata] = PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()], ATA_PROGRAM);
  const [supply, sigs] = await Promise.all([
    rpc((c) => c.getTokenSupply(mint)),
    rpc((c) => c.getSignaturesForAddress(ata, { limit: 100 })),
  ]);
  const ok = sigs.filter((s) => !s.err);
  const entries: BurnEntry[] = [];
  for (let i = 0; i < ok.length; i += 20) {
    const batch = ok.slice(i, i + 20);
    const txs = await rpc((c) => c.getParsedTransactions(batch.map((s) => s.signature), { maxSupportedTransactionVersion: 0 }));
    txs.forEach((tx) => { const e = tx && toEntry(tx, tx.transaction.signatures[0]); if (e) entries.push(e); });
  }
  entries.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
  const currentSupply = supply.value.uiAmount ?? Number(supply.value.amount) / 10 ** TOKEN_DECIMALS;
  const bb = entries.filter((e) => e.kind === "buyback");
  const data: BurnLedger = {
    wallet: BUYBACK_WALLET, mint: TOKEN_CA, initialSupply: TOKEN_INITIAL_SUPPLY, currentSupply,
    totalBurned: Math.max(0, TOKEN_INITIAL_SUPPLY - currentSupply),
    buybackBurned: bb.reduce((s, e) => s + e.tokensBurned, 0),
    buybackSol: bb.reduce((s, e) => s + (e.solSpent ?? 0), 0),
    buybacks: bb.length, entries, updatedAt: Date.now(),
  };
  cache = { at: Date.now(), data };
  return data;
}
