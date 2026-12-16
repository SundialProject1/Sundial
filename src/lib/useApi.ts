"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function useApi<T>(url: string | null, deps: unknown[] = [], refreshMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const alive = useRef(true);
  const load = useCallback(async () => {
    if (!url) { setData(null); return; }
    setLoading(true);
    try {
      const r = await fetch(url, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (alive.current) { setData(j as T); setError(null); }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (alive.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  useEffect(() => {
    alive.current = true;
    load();
    const id = refreshMs ? setInterval(load, refreshMs) : undefined;
    return () => { alive.current = false; if (id) clearInterval(id); };
  }, [load, refreshMs]);
  return { data, error, loading, reload: load };
}

export async function callTool<T = unknown>(name: string, input: unknown, wallet?: string | null) {
  const r = await fetch("/api/tools", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, input, wallet }) });
  const j = await r.json();
  return j as { text: string; data?: T; action?: import("./actions").PendingAction; isError?: boolean };
}
