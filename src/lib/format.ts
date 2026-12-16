export function fmtUsd(n: number | null | undefined, opts: { compact?: boolean } = {}) {
  if (n == null || !isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (opts.compact && abs >= 1_000_000_000) return "$" + (n / 1_000_000_000).toFixed(2) + "B";
  if (opts.compact && abs >= 1_000_000) return "$" + (n / 1_000_000).toFixed(2) + "M";
  if (opts.compact && abs >= 1_000) return "$" + (n / 1_000).toFixed(1) + "K";
  if (abs > 0 && abs < 0.01) return "$" + n.toPrecision(3);
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: abs < 1 ? 4 : 2 });
}
export function fmtNum(n: number | null | undefined, max = 4) {
  if (n == null || !isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return (n / 1e9).toFixed(2) + "B";
  if (abs >= 1_000_000) return (n / 1e6).toFixed(2) + "M";
  if (abs >= 10_000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (abs > 0 && abs < 0.0001) return n.toPrecision(3);
  return n.toLocaleString("en-US", { maximumFractionDigits: max });
}
export function fmtPct(n: number | null | undefined) {
  if (n == null || !isFinite(n)) return "—";
  return (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
}
export function short(addr: string, n = 4) {
  if (!addr) return "";
  return addr.length <= n * 2 + 1 ? addr : `${addr.slice(0, n)}…${addr.slice(-n)}`;
}
export function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}
export function fmtDate(ts: number) {
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
export function uid(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
