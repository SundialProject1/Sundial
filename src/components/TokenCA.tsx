"use client";
import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { TOKEN_CA, TOKEN_SYMBOL } from "@/lib/constants";

/** Contract-address chip with one-click copy. */
export default function TokenCA({ className = "" }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(TOKEN_CA); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {}
  };
  return (
    <button type="button" onClick={copy} title="Copy contract address"
      className={`group inline-flex max-w-full items-center gap-2 rounded-full border border-[#e7c98f]/70 bg-[#1a1008]/55 px-3.5 py-1.5 text-[12px] text-[#fbf3e2] backdrop-blur-sm transition hover:bg-[#1a1008]/75 ${className}`}>
      <span className="font-semibold tracking-[0.14em]" style={{ fontFamily: "var(--font-cinzel)" }}>${TOKEN_SYMBOL} CA</span>
      <span className="truncate font-mono opacity-90"><span className="hidden sm:inline">{TOKEN_CA}</span><span className="sm:hidden">{TOKEN_CA.slice(0, 6)}…{TOKEN_CA.slice(-6)}</span></span>
      {copied ? <Check size={14} className="shrink-0 text-[#efd28f]" /> : <Copy size={14} className="shrink-0 opacity-80 group-hover:opacity-100" />}
    </button>
  );
}
