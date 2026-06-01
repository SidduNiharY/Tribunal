// lib/realAgents.ts
import { getAdapter } from "./adapters";
import { RunAgentFn, MergeFn } from "./orchestrator";
import { mergePrompt } from "./prompts";
import { parseVerdict } from "./verdict";
import { saveDebate } from "./storage";

export const realRunAgent: RunAgentFn = ({ agent, prompt, model, timeoutMs, onDelta }) =>
  getAdapter(agent).run({ prompt, model, timeoutMs, onDelta });

export const realMerge: MergeFn = async ({ prompt, survivors, drafts, synthesizer, model, timeoutMs }) => {
  const text = await getAdapter(synthesizer).run({
    prompt: mergePrompt(prompt, survivors, drafts),
    model,
    timeoutMs,
    onDelta: () => {},
  });
  return parseVerdict(text);
};

export { saveDebate };
