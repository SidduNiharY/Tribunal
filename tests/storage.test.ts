// tests/storage.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { saveDebate, listDebates, loadDebate } from "@/lib/storage";
import { DebateRecord } from "@/lib/types";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "deb-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const rec: DebateRecord = {
  id: "123",
  timestamp: "2026-06-01T00:00:00.000Z",
  prompt: "Q",
  mode: "research",
  models: { synthesizer: "claude" },
  survivors: ["claude", "codex"],
  rounds: { r1: {}, r2: {}, r3: {} },
  verdict: { agreements: [], disagreements: [], bottomLine: "b" },
};

describe("storage", () => {
  it("saves then lists then loads", () => {
    const file = saveDebate(rec, dir);
    expect(file).toContain("123");
    const list = listDebates(dir);
    expect(list).toHaveLength(1);
    expect(list[0].prompt).toBe("Q");
    const loaded = loadDebate("123", dir);
    expect(loaded?.verdict?.bottomLine).toBe("b");
  });
  it("listDebates returns [] when dir missing", () => {
    expect(listDebates(path.join(dir, "nope"))).toEqual([]);
  });
});
