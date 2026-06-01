// lib/orchestrator.ts
import {
  AgentId,
  Mode,
  RoundId,
  StreamEvent,
  Verdict,
  DebateRecord,
  ModelSelection,
  ALL_AGENTS,
} from "./types";
import { round1Prompt, round2Prompt, round3Prompt } from "./prompts";

export type RunAgentFn = (args: {
  agent: AgentId;
  round: RoundId;
  prompt: string;
  model?: string;
  timeoutMs: number;
  onDelta: (t: string) => void;
}) => Promise<string>;

export type MergeFn = (args: {
  prompt: string;
  survivors: AgentId[];
  drafts: Partial<Record<AgentId, string>>;
  synthesizer: AgentId;
  model?: string;
  timeoutMs: number;
  onDelta: (t: string) => void;
}) => Promise<Verdict>;

export interface RunDebateOptions {
  prompt: string;
  mode: Mode;
  models: ModelSelection;
  timeoutMs: number;
  runAgent: RunAgentFn;
  mergeFn: MergeFn;
  emit: (e: StreamEvent) => void;
}

/** Run `fn`, retrying once after a short backoff — covers transient CLI/API blips. */
async function attempt<T>(fn: () => Promise<T>, retries = 1, delayMs = 1000): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (i < retries) await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

async function runPhase(
  round: RoundId,
  agents: AgentId[],
  promptFor: (a: AgentId) => string,
  o: RunDebateOptions
): Promise<Partial<Record<AgentId, string>>> {
  o.emit({ type: "round-start", round });
  const results: Partial<Record<AgentId, string>> = {};
  await Promise.all(
    agents.map(async (agent) => {
      o.emit({ type: "status", agent, status: "streaming" });
      try {
        const text = await attempt(() =>
          o.runAgent({
            agent,
            round,
            prompt: promptFor(agent),
            model: (o.models as any)[agent],
            timeoutMs: o.timeoutMs,
            onDelta: (t) => o.emit({ type: "delta", agent, round, text: t }),
          })
        );
        results[agent] = text;
        o.emit({ type: "status", agent, status: "done" });
      } catch (err: any) {
        console.error(`[debate] ${agent} round ${round} failed:`, err?.message ?? err);
        o.emit({ type: "status", agent, status: "unavailable" });
        o.emit({ type: "error", agent, message: err?.message ?? "failed" });
      }
    })
  );
  o.emit({ type: "round-end", round });
  return results;
}

export async function runDebate(o: RunDebateOptions): Promise<DebateRecord> {
  // R1 — independent
  const r1 = await runPhase(1, ALL_AGENTS, () => round1Prompt(o.prompt, o.mode), o);
  let survivors = ALL_AGENTS.filter((a) => r1[a]);
  if (survivors.length < 2)
    throw new Error("Debate needs at least 2 agents; too many failed in round 1.");

  // R2 — rebuttal (each sees the others' R1)
  const r2 = await runPhase(
    2,
    survivors,
    (a) => {
      const others = Object.fromEntries(
        survivors.filter((x) => x !== a).map((x) => [x, r1[x]!])
      );
      return round2Prompt(o.prompt, o.mode, others);
    },
    o
  );
  survivors = survivors.filter((a) => r2[a] ?? r1[a]);
  if (survivors.length < 2)
    throw new Error("Debate needs at least 2 agents; too many failed in round 2.");

  // R3 — verdict draft (each sees full debate)
  const r3 = await runPhase(
    3,
    survivors,
    (a) => {
      const all = Object.fromEntries(
        survivors.map((x) => [x, `${r1[x] ?? ""}\n\n${r2[x] ?? ""}`])
      );
      return round3Prompt(o.prompt, all);
    },
    o
  );
  const draftAgents = survivors.filter((a) => r3[a]);
  if (draftAgents.length < 2) throw new Error("Debate needs at least 2 verdict drafts.");

  // MERGE
  const drafts = Object.fromEntries(draftAgents.map((a) => [a, r3[a]!]));
  o.emit({ type: "status", agent: o.models.synthesizer, status: "thinking" });
  const verdict = await attempt(() =>
    o.mergeFn({
      prompt: o.prompt,
      survivors: draftAgents,
      drafts,
      synthesizer: o.models.synthesizer,
      model: (o.models as any)[o.models.synthesizer],
      timeoutMs: o.timeoutMs,
      onDelta: () => {},
    })
  );
  o.emit({ type: "verdict", verdict });

  const record: DebateRecord = {
    id: `${Date.now()}`,
    timestamp: new Date().toISOString(),
    prompt: o.prompt,
    mode: o.mode,
    models: o.models,
    survivors: draftAgents,
    rounds: { r1, r2, r3 },
    verdict,
  };
  o.emit({ type: "done", record });
  return record;
}
