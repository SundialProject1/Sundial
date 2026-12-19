/** Client-safe shapes for transactions the agents prepare and the user signs. */

/**
 * One Solana transaction for the wallet to sign and send: a base64-serialized, unsigned
 * VersionedTransaction whose fee payer is the connected wallet. The browser swaps in a fresh
 * blockhash just before signing, so a prepared action doesn't expire while the person reads it.
 */
export type TxRequest = { tx: string; label: string };

export type PendingAction = {
  id: string;
  kind: "swap" | "transfer" | "batch" | "wrap" | "unwrap" | "revoke" | "close" | "limit" | "cancel";
  title: string;
  summary: string;
  details: Record<string, string>;
  /** Wallet Standard chain, e.g. "solana:mainnet". */
  chainId: string;
  /** The wallet the transactions were built for (fee payer). */
  wallet: string;
  /** Sent in order; each waits for confirmation of the previous one. */
  steps: TxRequest[];
};
