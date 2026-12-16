"use client";
/** Client side of Rays: wallet sign-in session, server balance, and the auth header for paid requests. */
import { useCallback, useEffect, useState } from "react";
import { useWallet } from "./wallet";

export type RayEvent = { ts: number; rays: number; note: string; hash?: string; paid?: string };
export type RaysStatus =
  | { enforced: false }
  | { enforced: true; signedIn: false; guestFreeDaily: number; guestUsedToday: number }
  | { enforced: true; signedIn: true; wallet: string; balance: number; welcomed: boolean; usage: RayEvent[]; purchases: RayEvent[] };

const LS = (w: string) => `sundial-session:${w}`;

/** The exact text the wallet signs; must match the server's signInMessage. */
const signInMessage = (wallet: string, issuedAt: string) =>
  `Sign in to Sundial\n\nWallet: ${wallet}\nIssued: ${issuedAt}\n\nThis only proves you own this wallet. It is free and cannot move any funds.`;

export function sessionToken(wallet: string | null): string | null {
  if (!wallet || typeof localStorage === "undefined") return null;
  try {
    const s = JSON.parse(localStorage.getItem(LS(wallet)) ?? "null") as { token: string; exp: number } | null;
    return s && s.exp > Date.now() + 60_000 ? s.token : null;
  } catch { return null; }
}

export const authHeaders = (wallet: string | null): Record<string, string> => {
  const t = sessionToken(wallet);
  return t ? { authorization: `Bearer ${t}` } : {};
};

const listeners = new Set<() => void>();
export const raysChanged = () => listeners.forEach((f) => f());

export function useRays() {
  const { address, signMessage } = useWallet();
  const [status, setStatus] = useState<RaysStatus | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => { const f = () => setTick((t) => t + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/rays", { headers: authHeaders(address), cache: "no-store" }).then((r) => r.json()).then((j) => { if (alive && !j.error) setStatus(j); }).catch(() => {});
    return () => { alive = false; };
  }, [address, tick]);

  const signIn = useCallback(async () => {
    if (!address) throw new Error("Connect a wallet first.");
    const issuedAt = new Date().toISOString();
    const signature = await signMessage(signInMessage(address, issuedAt));
    const r = await fetch("/api/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: address, issuedAt, signature }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    localStorage.setItem(LS(address), JSON.stringify({ token: j.token, exp: j.exp }));
    raysChanged();
  }, [address, signMessage]);

  return { status, signedIn: !!sessionToken(address), signIn, refresh: raysChanged };
}
