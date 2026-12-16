"use client";
import { useMemo } from "react";
import { BUILT_IN_AGENTS, type AgentConfig } from "./agents";
import { useStore } from "./store";

export function useAgents() {
  const custom = useStore((s) => s.customAgents);
  return useMemo(() => {
    const all: AgentConfig[] = [...BUILT_IN_AGENTS, ...custom];
    const byId = Object.fromEntries(all.map((a) => [a.id, a]));
    return { all, byId, custom };
  }, [custom]);
}

export const HUE_BG: Record<string, string> = {
  clay: "bg-gradient-to-br from-[#2fae97] to-clay text-[#fdf8ec]",
  sky: "bg-gradient-to-br from-[#7f9db6] to-sky text-[#fdf8ec]",
  sun: "bg-gradient-to-br from-[#f6dfa4] to-[#d9a54c] text-[#5a3510]",
  moss: "bg-gradient-to-br from-[#93ad6e] to-moss text-[#fdf8ec]",
  rose: "bg-gradient-to-br from-[#cf7a5a] to-rose text-[#fdf8ec]",
  ink: "bg-ink text-[#f7ecd6]",
  violet: "bg-gradient-to-br from-[#9b82a8] to-violet text-[#fdf8ec]",
};

export function AgentBadge({ agent, size = 36 }: { agent: Pick<AgentConfig, "glyph" | "hue">; size?: number }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-xl shadow-[var(--shadow-sm)] ${HUE_BG[agent.hue] ?? HUE_BG.sun}`} style={{ width: size, height: size, fontSize: size * 0.5 }}>
      {agent.glyph}
    </span>
  );
}
