"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AgentConfig } from "./agents";
import type { PendingAction } from "./actions";
import { RAY_EXPIRY_DAYS, RAY_PER_MESSAGE, RAY_WELCOME_GRANT } from "./constants";
import { uid } from "./format";

export type Part =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; input: unknown; output?: string; status: "running" | "done" | "error" }
  | { type: "action"; action: PendingAction; status: "pending" | "sent" | "failed" | "declined"; hash?: string; error?: string };

export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; parts?: Part[]; ts: number; agentId?: string; agentName?: string };
export type Chat = { id: string; title: string; agentId: string; wallet: string | null; createdAt: number; updatedAt: number; messages: ChatMessage[] };

export type RayLot = { id: string; amount: number; remaining: number; purchasedAt: number; expiresAt: number; source: "welcome" | "topup"; hash?: string; paid?: string };
export type RayUsage = { ts: number; cost: number; chatId: string; note: string };
export type RayAccount = { lots: RayLot[]; usage: RayUsage[] };

export type ApiKeyMeta = { id: string; name: string; prefix: string; createdAt: number; lastUsed?: number };

type State = {
  theme: "light";
  slippageBps: number;
  defaultAgent: string;
  chats: Record<string, Chat>;
  customAgents: AgentConfig[];
  rays: Record<string, RayAccount>; // keyed by wallet or "guest"
  apiKeys: ApiKeyMeta[];
  // actions
  setTheme: (t: "light") => void;
  setSlippage: (bps: number) => void;
  setDefaultAgent: (id: string) => void;
  newChat: (agentId: string, wallet: string | null) => Chat;
  upsertMessage: (chatId: string, msg: ChatMessage) => void;
  updateMessage: (chatId: string, msgId: string, patch: (m: ChatMessage) => ChatMessage) => void;
  renameChat: (chatId: string, title: string) => void;
  deleteChat: (chatId: string) => void;
  saveAgent: (a: AgentConfig) => void;
  deleteAgent: (id: string) => void;
  ensureRays: (owner: string) => void;
  addRays: (owner: string, lot: Omit<RayLot, "id" | "remaining" | "expiresAt">) => void;
  spendRays: (owner: string, chatId: string, note?: string, cost?: number) => boolean;
  rayBalance: (owner: string) => number;
  addApiKey: (k: ApiKeyMeta) => void;
  removeApiKey: (id: string) => void;
  reset: () => void;
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      theme: "light",
      slippageBps: 50,
      defaultAgent: "sundial",
      chats: {},
      customAgents: [],
      rays: {},
      apiKeys: [],
      setTheme: (theme) => set({ theme }),
      setSlippage: (slippageBps) => set({ slippageBps }),
      setDefaultAgent: (defaultAgent) => set({ defaultAgent }),
      newChat: (agentId, wallet) => {
        const chat: Chat = { id: uid("c_"), title: "New conversation", agentId, wallet, createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
        set((s) => ({ chats: { ...s.chats, [chat.id]: chat } }));
        return chat;
      },
      upsertMessage: (chatId, msg) => set((s) => {
        const c = s.chats[chatId]; if (!c) return {};
        const i = c.messages.findIndex((m) => m.id === msg.id);
        const messages = i >= 0 ? c.messages.map((m) => (m.id === msg.id ? msg : m)) : [...c.messages, msg];
        const title = c.title === "New conversation" && msg.role === "user" ? msg.content.slice(0, 48) : c.title;
        return { chats: { ...s.chats, [chatId]: { ...c, messages, title, updatedAt: Date.now() } } };
      }),
      updateMessage: (chatId, msgId, patch) => set((s) => {
        const c = s.chats[chatId]; if (!c) return {};
        return { chats: { ...s.chats, [chatId]: { ...c, messages: c.messages.map((m) => (m.id === msgId ? patch(m) : m)), updatedAt: Date.now() } } };
      }),
      renameChat: (chatId, title) => set((s) => (s.chats[chatId] ? { chats: { ...s.chats, [chatId]: { ...s.chats[chatId], title } } } : {})),
      deleteChat: (chatId) => set((s) => { const chats = { ...s.chats }; delete chats[chatId]; return { chats }; }),
      saveAgent: (a) => set((s) => {
        const i = s.customAgents.findIndex((x) => x.id === a.id);
        const customAgents = i >= 0 ? s.customAgents.map((x) => (x.id === a.id ? { ...a, updatedAt: Date.now() } : x)) : [...s.customAgents, { ...a, createdAt: Date.now(), updatedAt: Date.now() }];
        return { customAgents };
      }),
      deleteAgent: (id) => set((s) => ({ customAgents: s.customAgents.filter((a) => a.id !== id) })),
      ensureRays: (owner) => set((s) => {
        if (s.rays[owner]) return {};
        const now = Date.now();
        return { rays: { ...s.rays, [owner]: { lots: [{ id: uid("lot_"), amount: RAY_WELCOME_GRANT, remaining: RAY_WELCOME_GRANT, purchasedAt: now, expiresAt: now + RAY_EXPIRY_DAYS * 86400000, source: "welcome" }], usage: [] } } };
      }),
      addRays: (owner, lot) => set((s) => {
        const acct = s.rays[owner] ?? { lots: [], usage: [] };
        const full: RayLot = { ...lot, id: uid("lot_"), remaining: lot.amount, expiresAt: lot.purchasedAt + RAY_EXPIRY_DAYS * 86400000 };
        return { rays: { ...s.rays, [owner]: { ...acct, lots: [...acct.lots, full] } } };
      }),
      spendRays: (owner, chatId, note = "message", cost = RAY_PER_MESSAGE) => {
        const s = get();
        const acct = s.rays[owner];
        if (!acct) return false;
        const now = Date.now();
        let left = cost;
        // Soonest-expiring lots are consumed first.
        const lots = [...acct.lots].sort((a, b) => a.expiresAt - b.expiresAt).map((l) => {
          if (left <= 0 || l.remaining <= 0 || l.expiresAt < now) return l;
          const take = Math.min(l.remaining, left); left -= take;
          return { ...l, remaining: +(l.remaining - take).toFixed(6) };
        });
        if (left > 0.0000001) return false;
        set({ rays: { ...s.rays, [owner]: { lots, usage: [{ ts: now, cost, chatId, note }, ...acct.usage].slice(0, 500) } } });
        return true;
      },
      rayBalance: (owner) => {
        const acct = get().rays[owner]; if (!acct) return 0;
        const now = Date.now();
        return +acct.lots.filter((l) => l.expiresAt > now).reduce((s, l) => s + l.remaining, 0).toFixed(4);
      },
      addApiKey: (k) => set((s) => ({ apiKeys: [k, ...s.apiKeys] })),
      removeApiKey: (id) => set((s) => ({ apiKeys: s.apiKeys.filter((k) => k.id !== id) })),
      reset: () => set({ chats: {}, customAgents: [], rays: {}, apiKeys: [] }),
    }),
    { name: "sundial-solana-v1" },
  ),
);

export function ownerKey(wallet?: string | null) { return wallet || "guest"; }
