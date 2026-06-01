// components/AgentColumn.tsx
"use client";
import { AgentId, AgentStatus, RoundId } from "@/lib/types";

const META: Record<AgentId, { name: string; color: string }> = {
  claude: { name: "CLAUDE", color: "#d97757" },
  codex: { name: "CODEX", color: "#10a37f" },
  gemini: { name: "GEMINI", color: "#4285f4" },
};

const ROUND_LABEL: Record<RoundId, string> = {
  1: "ROUND 1 · OPENING",
  2: "ROUND 2 · REBUTTAL",
  3: "ROUND 3 · VERDICT DRAFT",
};

export function AgentColumn({
  id,
  model,
  status,
  text,
  activeRound,
}: {
  id: AgentId;
  model?: string;
  status: AgentStatus;
  text: Record<RoundId, string>;
  activeRound: RoundId | 0;
}) {
  const m = META[id];
  const dim = status === "unavailable";
  return (
    <div
      className={`rounded-xl overflow-hidden border bg-[var(--panel)] flex flex-col ${dim ? "opacity-50" : ""}`}
      style={{ borderColor: status === "streaming" ? m.color : "var(--panel-border)" }}
    >
      <div className={`grad-${id} px-3 py-2 flex items-center justify-between`}>
        <span className="text-white text-xs font-extrabold tracking-wide">{m.name}</span>
        <span className="text-white/80 text-[10px] bg-black/20 rounded px-1.5 py-0.5">{model ?? "default"}</span>
      </div>
      <div className="p-3 space-y-3 text-sm overflow-auto">
        {status === "unavailable" && (
          <p className="text-red-400 text-xs">● unavailable — dropped from debate</p>
        )}
        {([1, 2, 3] as RoundId[]).map((r) =>
          text[r] || activeRound === r ? (
            <div key={r}>
              <div
                className="text-[10px] tracking-wider mb-1"
                style={{ color: activeRound === r ? m.color : "var(--muted)" }}
              >
                {ROUND_LABEL[r]}
                {activeRound === r && status === "streaming" ? " ●" : ""}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed">{text[r]}</p>
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}
