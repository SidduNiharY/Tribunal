// lib/adapters/index.ts
import { AgentId } from "../types";
import { AgentAdapter } from "./types";
import { claudeAdapter } from "./claude";
import { codexAdapter } from "./codex";
import { geminiAdapter } from "./gemini";

const REGISTRY: Record<AgentId, AgentAdapter> = {
  claude: claudeAdapter,
  codex: codexAdapter,
  gemini: geminiAdapter,
};

export function getAdapter(id: AgentId): AgentAdapter {
  return REGISTRY[id];
}

export { claudeAdapter, codexAdapter, geminiAdapter };
