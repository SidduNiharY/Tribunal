// tests/adapters/run.test.ts
import { describe, it, expect, vi } from "vitest";
import { runCli } from "@/lib/adapters/run";
import { lineSplitter, extractClaude } from "@/lib/adapters/parse";
import { claudeAdapter } from "@/lib/adapters/claude";
import { codexAdapter } from "@/lib/adapters/codex";
import { geminiAdapter } from "@/lib/adapters/gemini";
import { getAdapter } from "@/lib/adapters";

function fakeSpawn(lines: string[], code = 0, delayMs = 0) {
  return () => {
    const handlers: any = {};
    const child = {
      stdout: { on: (_: string, cb: any) => (handlers.data = cb) },
      stderr: { on: (_: string, _cb: any) => {} },
      on: (ev: string, cb: any) => {
        handlers[ev] = cb;
      },
      kill: vi.fn(),
    };
    setTimeout(() => {
      lines.forEach((l) => handlers.data?.(Buffer.from(l + "\n")));
      handlers.close?.(code);
    }, delayMs);
    return child as any;
  };
}

const parserFactory = () => {
  const split = lineSplitter();
  return (chunk: string) => split(chunk).map(extractClaude).filter(Boolean);
};

describe("runCli", () => {
  it("accumulates deltas and resolves full text on exit 0", async () => {
    const deltas: string[] = [];
    const text = await runCli({
      command: "claude",
      args: ["-p", "x"],
      timeoutMs: 1000,
      createParser: parserFactory,
      onDelta: (t) => deltas.push(t),
      spawnFn: fakeSpawn([
        JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", delta: { text: "Hel" } } }),
        JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", delta: { text: "lo" } } }),
      ]),
    });
    expect(deltas).toEqual(["Hel", "lo"]);
    expect(text).toBe("Hello");
  });

  it("rejects on non-zero exit", async () => {
    await expect(
      runCli({
        command: "claude",
        args: [],
        timeoutMs: 1000,
        createParser: parserFactory,
        onDelta: () => {},
        spawnFn: fakeSpawn([], 1),
      })
    ).rejects.toThrow(/exit/i);
  });

  it("rejects and kills on timeout", async () => {
    await expect(
      runCli({
        command: "claude",
        args: [],
        timeoutMs: 10,
        createParser: parserFactory,
        onDelta: () => {},
        spawnFn: fakeSpawn(["x"], 0, 50),
      })
    ).rejects.toThrow(/timed out/i);
  });
});

describe("buildArgs", () => {
  it("claude includes print + stream-json + model", () => {
    const a = claudeAdapter.buildArgs("hello", "opus");
    expect(a).toContain("-p");
    expect(a).toContain("hello");
    expect(a).toContain("stream-json");
    expect(a).toContain("opus");
  });
  it("codex uses exec + model override when given", () => {
    const a = codexAdapter.buildArgs("hello", "gpt-5");
    expect(a[0]).toBe("exec");
    expect(a.join(" ")).toContain("model=gpt-5");
  });
  it("gemini includes -p and -o stream-json", () => {
    const a = geminiAdapter.buildArgs("hello", "gemini-2.5-pro");
    expect(a).toContain("-p");
    expect(a).toContain("stream-json");
    expect(a).toContain("gemini-2.5-pro");
  });
  it("registry resolves all three", () => {
    expect(getAdapter("claude").id).toBe("claude");
    expect(getAdapter("codex").id).toBe("codex");
    expect(getAdapter("gemini").id).toBe("gemini");
  });
});
