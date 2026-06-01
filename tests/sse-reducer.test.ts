// tests/sse-reducer.test.ts
import { describe, it, expect } from "vitest";
import { debateReducer, initialDebateState } from "@/lib/sseClient";

describe("debateReducer", () => {
  it("appends deltas per agent+round", () => {
    let s = initialDebateState();
    s = debateReducer(s, { type: "delta", agent: "claude", round: 1, text: "Hi" });
    s = debateReducer(s, { type: "delta", agent: "claude", round: 1, text: "!" });
    expect(s.text.claude[1]).toBe("Hi!");
  });
  it("tracks status and current round", () => {
    let s = initialDebateState();
    s = debateReducer(s, { type: "round-start", round: 2 });
    s = debateReducer(s, { type: "status", agent: "codex", status: "streaming" });
    expect(s.round).toBe(2);
    expect(s.status.codex).toBe("streaming");
  });
  it("stores the verdict", () => {
    let s = initialDebateState();
    s = debateReducer(s, { type: "verdict", verdict: { agreements: [], disagreements: [], bottomLine: "b" } });
    expect(s.verdict?.bottomLine).toBe("b");
  });
  it("reset returns a fresh state", () => {
    let s = initialDebateState();
    s = debateReducer(s, { type: "delta", agent: "gemini", round: 1, text: "x" });
    s = debateReducer(s, { type: "reset" });
    expect(s.text.gemini[1]).toBe("");
    expect(s.round).toBe(0);
  });
});
