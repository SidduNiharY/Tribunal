// components/Header.tsx
"use client";
import { AgentId, Mode, ModelSelection, RoundId } from "@/lib/types";

const MODELS: Record<AgentId, string[]> = {
  claude: ["opus", "sonnet"],
  codex: ["gpt-5", "gpt-5-mini"],
  gemini: ["gemini-2.5-pro", "gemini-2.5-flash"],
};

export function Header({
  mode,
  setMode,
  models,
  setModels,
  round,
  running,
  onOpenHistory,
}: {
  mode: Mode;
  setMode: (m: Mode) => void;
  models: ModelSelection;
  setModels: (m: ModelSelection) => void;
  round: RoundId | 0;
  running: boolean;
  onOpenHistory?: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--panel-border)]">
      <span className="text-base font-extrabold tracking-widest gradient-wordmark">⚔ TRIBUNAL</span>
      <div className="flex flex-wrap items-center gap-2">
        {onOpenHistory && (
          <button
            onClick={onOpenHistory}
            className="text-[11px] text-[var(--muted)] border border-[var(--panel-border)] rounded px-2 py-1"
          >
            history ▾
          </button>
        )}
        <div className="flex gap-1 bg-[var(--panel)] rounded-full p-0.5 text-xs">
          {(["research", "create"] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-full capitalize ${
                mode === m ? "grad-claude text-white font-semibold" : "text-[var(--muted)]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        {(["claude", "codex", "gemini"] as AgentId[]).map((a) => (
          <select
            key={a}
            value={models[a] ?? MODELS[a][0]}
            onChange={(e) => setModels({ ...models, [a]: e.target.value })}
            className="bg-[var(--panel)] border border-[var(--panel-border)] rounded px-1.5 py-1 text-[11px]"
          >
            {MODELS[a].map((m) => (
              <option key={m} value={m}>
                {a}: {m}
              </option>
            ))}
          </select>
        ))}
        <select
          value={models.synthesizer}
          onChange={(e) => setModels({ ...models, synthesizer: e.target.value as AgentId })}
          className="bg-[var(--panel)] border border-[var(--panel-border)] rounded px-1.5 py-1 text-[11px]"
        >
          {(["claude", "codex", "gemini"] as AgentId[]).map((a) => (
            <option key={a} value={a}>
              merge: {a}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-[#f59e0b] w-28 text-right">
          {running ? `● Round ${round || 1} of 3` : "idle"}
        </span>
      </div>
    </header>
  );
}
