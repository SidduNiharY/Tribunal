// components/Header.tsx
"use client";
import { Fragment } from "react";
import { AgentId, Mode, ModelSelection, RoundId } from "@/lib/types";

// Suggestions only — the field is free-text, so any exact model ID your CLI
// offers works (e.g. a newer Gemini or GPT variant). Blank = the CLI's own default.
const MODEL_SUGGESTIONS: Record<AgentId, string[]> = {
  claude: [
    "opus",
    "claude-opus-4-8",
    "sonnet",
    "claude-sonnet-4-6",
    "haiku",
    "claude-haiku-4-5-20251001",
  ],
  codex: ["gpt-5.5", "gpt-5.5-codex", "gpt-5", "gpt-5-codex", "gpt-5-mini", "o3"],
  gemini: [
    "gemini-3-pro-preview",
    "gemini-3-flash-preview",
    "gemini-3.1-flash-lite",
    "gemini-2.5-pro",
    "gemini-2.5-flash",
  ],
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
          <Fragment key={a}>
            <input
              list={`models-${a}`}
              value={models[a] ?? ""}
              onChange={(e) => setModels({ ...models, [a]: e.target.value })}
              placeholder={`${a}: default`}
              spellCheck={false}
              title={`${a} model — type any exact model ID, or leave blank for the CLI default`}
              className="bg-[var(--panel)] border border-[var(--panel-border)] rounded px-1.5 py-1 text-[11px] w-36"
            />
            <datalist id={`models-${a}`}>
              {MODEL_SUGGESTIONS[a].map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Fragment>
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
