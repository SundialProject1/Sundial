/**
 * Jupiter Trigger (limit orders), v1. Jupiter returns an unsigned transaction that only the
 * user's wallet signs; its keepers fill the order on-chain when the market reaches the price.
 * Sundial never holds keys or funds for these orders.
 */
import { jup } from "./jupiter";

export const LIMIT_MIN_USD = 5;

type Create = { order: string; transaction: string; requestId: string };
export async function createLimitOrder(p: { maker: string; inputMint: string; outputMint: string; makingRaw: bigint; takingRaw: bigint; expiresAt?: number }) {
  return jup<Create>("/trigger/v1/createOrder", 0, {
    method: "POST",
    body: JSON.stringify({
      inputMint: p.inputMint, outputMint: p.outputMint, maker: p.maker, payer: p.maker,
      params: { makingAmount: p.makingRaw.toString(), takingAmount: p.takingRaw.toString(), ...(p.expiresAt ? { expiredAt: String(Math.floor(p.expiresAt / 1000)) } : {}) },
      computeUnitPrice: "auto",
    }),
  });
}

export type LimitOrder = { orderKey: string; inputMint: string; outputMint: string; makingAmount: number; takingAmount: number; remainingMakingAmount: number; expiredAt: string | null; createdAt: string };
export async function activeLimitOrders(user: string): Promise<LimitOrder[]> {
  const r = await jup<{ orders?: Record<string, unknown>[] }>(`/trigger/v1/getTriggerOrders?user=${user}&orderStatus=active`, 0);
  return (r.orders ?? []).map((o) => ({
    orderKey: String(o.orderKey ?? o.order ?? ""), inputMint: String(o.inputMint ?? ""), outputMint: String(o.outputMint ?? ""),
    makingAmount: Number(o.makingAmount ?? 0), takingAmount: Number(o.takingAmount ?? 0), remainingMakingAmount: Number(o.remainingMakingAmount ?? o.makingAmount ?? 0),
    expiredAt: (o.expiredAt as string) ?? null, createdAt: String(o.createdAt ?? ""),
  }));
}

export async function cancelLimitOrders(maker: string, order?: string): Promise<string[]> {
  if (order) {
    const r = await jup<{ transaction: string }>("/trigger/v1/cancelOrder", 0, { method: "POST", body: JSON.stringify({ maker, order, computeUnitPrice: "auto" }) });
    return [r.transaction];
  }
  const r = await jup<{ transactions: string[] }>("/trigger/v1/cancelOrders", 0, { method: "POST", body: JSON.stringify({ maker, computeUnitPrice: "auto" }) });
  return r.transactions ?? [];
}
