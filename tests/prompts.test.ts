// tests/prompts.test.ts
import { describe, it, expect } from "vitest";
import { round1Prompt, round2Prompt, round3Prompt, mergePrompt } from "@/lib/prompts";

describe("prompts", () => {
  it("round1 research mentions evidence and embeds the question", () => {
    const p = round1Prompt("Is X true?", "research");
    expect(p).toContain("Is X true?");
    expect(p.toLowerCase()).toContain("evidence");
  });

  it("round1 create asks for a concrete proposal", () => {
    const p = round1Prompt("Build a logo", "create");
    expect(p.toLowerCase()).toContain("propose");
  });

  it("round2 includes the other agents' answers labeled by name", () => {
    const p = round2Prompt("Q", "research", { codex: "ANS_CODEX", gemini: "ANS_GEMINI" });
    expect(p).toContain("ANS_CODEX");
    expect(p).toContain("ANS_GEMINI");
    expect(p.toLowerCase()).toContain("disagree");
  });

  it("round3 asks for agreements and disagreements", () => {
    const p = round3Prompt("Q", { claude: "a", codex: "b" });
    expect(p.toLowerCase()).toContain("agree");
    expect(p.toLowerCase()).toContain("disagree");
  });

  it("merge prompt requests strict JSON and names present agents", () => {
    const p = mergePrompt("Q", ["claude", "codex"], { claude: "d1", codex: "d2" });
    expect(p).toContain("JSON");
    expect(p).toContain("bottomLine");
    expect(p).toContain("claude");
    expect(p).not.toContain("gemini");
  });
});
