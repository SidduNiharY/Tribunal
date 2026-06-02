// components/AgentColumn.tsx
"use client";
import { AgentId, AgentStatus, RoundId } from "@/lib/types";
import { Markdown } from "./Markdown";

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
  const rounds = ([1, 2, 3] as RoundId[]).filter((r) => text[r] || activeRound === r);

  return (
    <div
      className={`rounded-xl overflow-hidden border bg-[var(--panel)] flex flex-col min-h-0 ${
        dim ? "opacity-60" : ""
      }`}
      style={{ borderColor: status === "streaming" ? m.color : "var(--panel-border)" }}
    >
      {/* sticky agent header */}
      <div className={`grad-${id} px-3 py-2 flex items-center justify-between shrink-0`}>
        <span className="text-white text-xs font-extrabold tracking-wide">{m.name}</span>
        <span className="text-white/80 text-[10px] bg-black/20 rounded px-1.5 py-0.5">
          {model || "default"}
        </span>
      </div>

      {/* scrolling chat thread: one bubble per round, newest at the bottom */}
      <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1 min-h-0">
        {status === "unavailable" && (
          <p className="text-red-400 text-xs">● unavailable — dropped from debate</p>
        )}
        {rounds.length === 0 && status === "idle" && (
          <p className="text-[var(--muted)] text-xs italic">waiting…</p>
        )}

        {rounds.map((r) => {
          const live = r === activeRound && status === "streaming";
          const body = text[r] ?? "";
          return (
            <div
              key={r}
              className="rounded-lg bg-[#120f1c] border overflow-hidden"
              style={{ borderColor: live ? m.color : "var(--panel-border)" }}
            >
              <div
                className="px-2.5 py-1 text-[9px] tracking-wider border-b border-[var(--panel-border)] flex items-center gap-1.5"
                style={{ color: live ? m.color : "var(--muted)" }}
              >
                <span>{ROUND_LABEL[r]}</span>
                {live && <span className="animate-pulse">●</span>}
              </div>
              <div className="px-2.5 py-2">
                {live ? (
                  <p className="whitespace-pre-wrap leading-relaxed text-[13px] text-[var(--text)]">
                    {body}
                    <span className="animate-pulse">▋</span>
                  </p>
                ) : (
                  <Markdown>{body}</Markdown>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
