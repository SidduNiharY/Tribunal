// lib/types.ts
export type AgentId = "claude" | "codex" | "gemini";
export type Mode = "research" | "create";
export type RoundId = 1 | 2 | 3; // 1 independent, 2 rebuttal, 3 verdict draft
export type AgentStatus = "idle" | "thinking" | "streaming" | "done" | "unavailable";

export interface ModelSelection {
  claude?: string;
  codex?: string;
  gemini?: string;
  synthesizer: AgentId; // who runs MERGE; default "claude"
}

export interface Verdict {
  agreements: { point: string; detail: string }[];
  disagreements: { topic: string; positions: Partial<Record<AgentId, string>> }[];
  bottomLine: string;
}

export type StreamEvent =
  | { type: "round-start"; round: RoundId }
  | { type: "status"; agent: AgentId; status: AgentStatus }
  | { type: "delta"; agent: AgentId; round: RoundId; text: string }
  | { type: "round-end"; round: RoundId }
  | { type: "verdict"; verdict: Verdict }
  | { type: "error"; agent?: AgentId; message: string }
  | { type: "done"; record: DebateRecord };

export interface DebateRecord {
  id: string;
  timestamp: string; // ISO
  prompt: string;
  mode: Mode;
  models: ModelSelection;
  survivors: AgentId[];
  rounds: {
    r1: Partial<Record<AgentId, string>>;
    r2: Partial<Record<AgentId, string>>;
    r3: Partial<Record<AgentId, string>>;
  };
  verdict: Verdict | null;
}

export const ALL_AGENTS: AgentId[] = ["claude", "codex", "gemini"];
