"use client";
/**
 * Minimal Solana wallet layer on the Wallet Standard (Phantom, Solflare, Backpack, Glow, OKX, …):
 * discovery, silent reconnect, account-change tracking, and signing prepared actions.
 * Every transaction gets a fresh blockhash right before the wallet signs it, then is confirmed
 * through the server's RPC proxy.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { CHAIN_ID, CHAIN_NAME } from "./constants";
import type { PendingAction, TxRequest } from "./actions";

export type WalletInfo = { name: string; icon: string };

type ConnectFeature = { connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }> };
type DisconnectFeature = { disconnect: () => Promise<void> };
type EventsFeature = { on: (event: "change", cb: (p: { accounts?: readonly WalletAccount[] }) => void) => () => void };
type SignAndSendFeature = { signAndSendTransaction: (...inputs: { account: WalletAccount; chain: string; transaction: Uint8Array; options?: { skipPreflight?: boolean; preflightCommitment?: string; maxRetries?: number } }[]) => Promise<{ signature: Uint8Array }[]> };
type SignMessageFeature = { signMessage: (...inputs: { account: WalletAccount; message: Uint8Array }[]) => Promise<{ signedMessage: Uint8Array; signature: Uint8Array }[]> };
type SignFeature = { signTransaction: (...inputs: { account: WalletAccount; chain?: string; transaction: Uint8Array }[]) => Promise<{ signedTransaction: Uint8Array }[]> };

const feat = <T,>(w: Wallet, name: string) => (w.features as Record<string, unknown>)[name] as T | undefined;
const isSolanaWallet = (w: Wallet) => w.chains.some((c) => c.startsWith("solana:")) && !!feat(w, "standard:connect") && (!!feat(w, "solana:signAndSendTransaction") || !!feat(w, "solana:signTransaction"));

type WalletState = {
  address: string | null;
  connecting: boolean;
  wallet: WalletInfo | null;
  wallets: Wallet[];
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  connect: (w?: Wallet) => Promise<void>;
  disconnect: () => void;
  /** Send every step of an action in order; resolves with all signatures. */
  sendAction: (a: Pick<PendingAction, "steps">, onStep?: (i: number, sig?: string) => void) => Promise<string[]>;
  sendTx: (tx: TxRequest) => Promise<string>;
  /** Sign a plain-text message (sign-in). Resolves with the base58 signature. */
  signMessage: (text: string) => Promise<string>;
};

const Ctx = createContext<WalletState | null>(null);
const LS_KEY = "sundial-sol-wallet";

// ───────────── RPC through the server proxy ─────────────
export async function rpcCall<T>(method: string, params: unknown[] = []): Promise<T> {
  const r = await fetch("/api/rpc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = (await r.json().catch(() => null)) as { result?: T; error?: { message: string } } | null;
  if (!j) throw new Error(`RPC proxy error (HTTP ${r.status})`);
  if (j.error) throw new Error(j.error.message);
  return j.result as T;
}

const b64ToBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bytesToB64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Status = { err: unknown; confirmationStatus?: "processed" | "confirmed" | "finalized" } | null;

async function confirm(sig: string, lastValidBlockHeight: number, rebroadcast?: () => Promise<unknown>) {
  const started = Date.now();
  for (let i = 0; ; i++) {
    const st = await rpcCall<{ value: Status[] }>("getSignatureStatuses", [[sig]]).catch(() => null);
    const s = st?.value?.[0];
    if (s?.err) throw new Error(`Transaction failed on-chain: ${JSON.stringify(s.err)} (${sig})`);
    if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return;
    if (i % 3 === 2) {
      const h = await rpcCall<number>("getBlockHeight", [{ commitment: "confirmed" }]).catch(() => 0);
      if (h > lastValidBlockHeight) throw new Error(`The transaction expired before it landed. Nothing was sent; try again. (${sig})`);
      await rebroadcast?.().catch(() => {});
    }
    if (Date.now() - started > 120_000) throw new Error(`Still unconfirmed after 2 minutes. Check the explorer for ${sig}.`);
    await sleep(1500);
  }
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [active, setActive] = useState<Wallet | null>(null);
  const [account, setAccount] = useState<WalletAccount | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const ref = useRef<{ w: Wallet | null; a: WalletAccount | null }>({ w: null, a: null });
  useEffect(() => { ref.current = { w: active, a: account }; }, [active, account]);

  // Wallet Standard discovery.
  useEffect(() => {
    const api = getWallets();
    const refresh = () => setWallets(api.get().filter(isSolanaWallet));
    refresh();
    const offReg = api.on("register", refresh);
    const offUnreg = api.on("unregister", refresh);
    return () => { offReg(); offUnreg(); };
  }, []);

  const attach = useCallback(async (w: Wallet, silent: boolean) => {
    const c = feat<ConnectFeature>(w, "standard:connect")!;
    const { accounts } = await c.connect(silent ? { silent: true } : undefined);
    const acct = (accounts.length ? accounts : w.accounts).find((a) => a.chains.some((ch) => ch.startsWith("solana:")) || a.chains.length === 0) ?? accounts[0];
    if (!acct) return false;
    ref.current = { w, a: acct };
    setActive(w); setAccount(acct);
    localStorage.setItem(LS_KEY, w.name);
    return true;
  }, []);

  // Silent reconnect to the last wallet.
  useEffect(() => {
    const last = localStorage.getItem(LS_KEY);
    if (!last || active) return;
    const w = wallets.find((x) => x.name === last);
    if (w) Promise.resolve().then(() => attach(w, true)).catch(() => {});
  }, [wallets, active, attach]);

  // Follow account changes inside the wallet.
  useEffect(() => {
    if (!active) return;
    const ev = feat<EventsFeature>(active, "standard:events");
    if (!ev) return;
    return ev.on("change", ({ accounts }) => {
      if (!accounts) return;
      if (accounts.length) { setAccount(accounts[0]); ref.current.a = accounts[0]; }
      else { setActive(null); setAccount(null); localStorage.removeItem(LS_KEY); }
    });
  }, [active]);

  const connect = useCallback(async (w?: Wallet) => {
    const pick = w ?? (wallets.length === 1 ? wallets[0] : null);
    if (!pick) { setModalOpen(true); return; }
    setConnecting(true);
    try { if (await attach(pick, false)) setModalOpen(false); } finally { setConnecting(false); }
  }, [wallets, attach]);

  const disconnect = useCallback(() => {
    const w = ref.current.w;
    if (w) feat<DisconnectFeature>(w, "standard:disconnect")?.disconnect().catch(() => {});
    ref.current = { w: null, a: null };
    setActive(null); setAccount(null);
    localStorage.removeItem(LS_KEY);
  }, []);

  const sendTx = useCallback(async (step: TxRequest): Promise<string> => {
    const { w, a } = ref.current;
    if (!w || !a) throw new Error("Connect a wallet first.");
    const tx = VersionedTransaction.deserialize(b64ToBytes(step.tx));
    const payer = tx.message.staticAccountKeys[0]?.toBase58();
    if (payer !== a.address) throw new Error("This was prepared for a different wallet. Ask the agent to prepare it again.");
    // Fresh blockhash so an action prepared a while ago doesn't expire.
    const { value: bh } = await rpcCall<{ value: { blockhash: string; lastValidBlockHeight: number } }>("getLatestBlockhash", [{ commitment: "confirmed" }]);
    tx.message.recentBlockhash = bh.blockhash;
    const bytes = tx.serialize();

    const sas = feat<SignAndSendFeature>(w, "solana:signAndSendTransaction");
    const sign = feat<SignFeature>(w, "solana:signTransaction");
    if (sas) {
      // Preferred: the wallet signs and lands it (wallets add their own simulation and protections).
      const [{ signature }] = await sas.signAndSendTransaction({ account: a, chain: CHAIN_ID, transaction: bytes, options: { preflightCommitment: "confirmed" } })
        .catch((e) => { throw isUserReject(e) ? e : new Error(simulationText(e)); });
      const sig = bs58.encode(signature);
      await confirm(sig, bh.lastValidBlockHeight);
      return sig;
    }
    // Fallback: the wallet signs, we broadcast through our RPC and re-broadcast while waiting.
    const [{ signedTransaction }] = await sign!.signTransaction({ account: a, chain: CHAIN_ID, transaction: bytes });
    const raw = bytesToB64(signedTransaction);
    const send = () => rpcCall<string>("sendTransaction", [raw, { encoding: "base64", preflightCommitment: "confirmed", maxRetries: 0 }]);
    const sig = await send().catch((e) => { throw new Error(simulationText(e)); });
    await confirm(sig, bh.lastValidBlockHeight, send);
    return sig;
  }, []);

  const signMessage = useCallback(async (text: string): Promise<string> => {
    const { w, a } = ref.current;
    if (!w || !a) throw new Error("Connect a wallet first.");
    const f = feat<SignMessageFeature>(w, "solana:signMessage");
    if (!f) throw new Error(`${w.name} can't sign messages. Try Phantom, Solflare or Backpack.`);
    const [{ signature }] = await f.signMessage({ account: a, message: new TextEncoder().encode(text) });
    return bs58.encode(signature);
  }, []);

  const sendAction = useCallback(async (act: Pick<PendingAction, "steps">, onStep?: (i: number, sig?: string) => void) => {
    const sigs: string[] = [];
    for (let i = 0; i < act.steps.length; i++) {
      onStep?.(i);
      const s = await sendTx(act.steps[i]);
      sigs.push(s);
      onStep?.(i, s);
    }
    return sigs;
  }, [sendTx]);

  const value = useMemo<WalletState>(() => ({
    address: account?.address ?? null, connecting, wallet: active ? { name: active.name, icon: active.icon } : null, wallets,
    modalOpen, openModal: () => setModalOpen(true), closeModal: () => setModalOpen(false),
    connect, disconnect, sendAction, sendTx, signMessage,
  }), [account, connecting, active, wallets, modalOpen, connect, disconnect, sendAction, sendTx, signMessage]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Turn an RPC simulation failure into something a person can act on. */
function simulationText(e: unknown) {
  const m = errorText(e);
  if (/insufficient (funds|lamports)|0x1\b/i.test(m)) return "Not enough SOL to cover this transaction plus fees and rent.";
  if (/slippage|0x1771|exceeds desired slippage/i.test(m)) return "The price moved past your slippage limit. Get a new quote and try again.";
  if (/blockhash not found/i.test(m)) return "The network didn't recognise the blockhash. Try again.";
  return m;
}

export function useWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet must be used inside WalletProvider");
  return v;
}

export function errorText(e: unknown) {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  return m.split("\n")[0];
}
export const isUserReject = (e: unknown) => /reject|denied|cancel|declined|4001|user closed/i.test(errorText(e));

export { CHAIN_NAME };
