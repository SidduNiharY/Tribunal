// tests/orchestrator.test.ts
import { describe, it, expect, vi } from "vitest";
import { runDebate, RunAgentFn } from "@/lib/orchestrator";
import { StreamEvent, AgentId, RoundId } from "@/lib/types";

function makeRunAgent(failFor: Partial<Record<AgentId, RoundId>> = {}): RunAgentFn {
  return async ({ agent, round, onDelta }) => {
    if (failFor[agent] === round) throw new Error("boom");
    const text = `${agent}-r${round}`;
    onDelta(text);
    return text;
  };
}

function collect(): { emit: (e: StreamEvent) => void; events: StreamEvent[] } {
  const events: StreamEvent[] = [];
  return { emit: (e) => events.push(e), events };
}

describe("runDebate", () => {
  it("runs all four phases and emits a verdict for 3 healthy agents", async () => {
    const { emit, events } = collect();
    const mergeFn = vi.fn().mockResolvedValue({ agreements: [], disagreements: [], bottomLine: "ok" });
    const rec = await runDebate({
      prompt: "Q",
      mode: "research",
      models: { synthesizer: "claude" },
      timeoutMs: 1000,
      runAgent: makeRunAgent(),
      mergeFn,
      emit,
    });
    const rounds = events.filter((e) => e.type === "round-start").map((e: any) => e.round);
    expect(rounds).toEqual([1, 2, 3]);
    expect(events.some((e) => e.type === "verdict")).toBe(true);
    expect(rec.survivors).toEqual(["claude", "codex", "gemini"]);
    expect(rec.verdict?.bottomLine).toBe("ok");
  });

  it("continues with 2 survivors when one fails R1", async () => {
    const { emit, events } = collect();
    const mergeFn = vi.fn().mockResolvedValue({ agreements: [], disagreements: [], bottomLine: "x" });
    const rec = await runDebate({
      prompt: "Q",
      mode: "research",
      models: { synthesizer: "claude" },
      timeoutMs: 1000,
      runAgent: makeRunAgent({ gemini: 1 }),
      mergeFn,
      emit,
    });
    expect(rec.survivors.sort()).toEqual(["claude", "codex"]);
    expect(events.some((e) => e.type === "error" && (e as any).agent === "gemini")).toBe(true);
    const r2 = events.filter((e) => e.type === "delta" && (e as any).round === 2).map((e: any) => e.agent);
    expect(r2).not.toContain("gemini");
  });

  it("aborts when fewer than 2 survive R1", async () => {
    const { emit } = collect();
    const mergeFn = vi.fn();
    await expect(
      runDebate({
        prompt: "Q",
        mode: "research",
        models: { synthesizer: "claude" },
        timeoutMs: 1000,
        runAgent: makeRunAgent({ codex: 1, gemini: 1 }),
        mergeFn,
        emit,
      })
    ).rejects.toThrow(/at least 2/i);
    expect(mergeFn).not.toHaveBeenCalled();
  });

  it("retries a transient failure once, then succeeds", async () => {
    const { emit } = collect();
    const mergeFn = vi.fn().mockResolvedValue({ agreements: [], disagreements: [], bottomLine: "ok" });
    let codexR2 = 0;
    const runAgent: RunAgentFn = async ({ agent, round, onDelta }) => {
      if (agent === "codex" && round === 2) {
        codexR2++;
        if (codexR2 === 1) throw new Error("transient blip");
      }
      const t = `${agent}-r${round}`;
      onDelta(t);
      return t;
    };
    const rec = await runDebate({
      prompt: "Q",
      mode: "research",
      models: { synthesizer: "claude" },
      timeoutMs: 1000,
      runAgent,
      mergeFn,
      emit,
    });
    expect(codexR2).toBe(2); // failed once, retried, succeeded
    expect(rec.survivors).toContain("codex");
  });
});
