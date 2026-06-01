// tests/adapters/parse.test.ts
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import {
  extractClaude,
  extractGemini,
  cleanCodex,
  lineSplitter,
} from "@/lib/adapters/parse";

describe("lineSplitter", () => {
  it("buffers partial lines across chunks", () => {
    const split = lineSplitter();
    expect(split('{"a":1}\n{"b":')).toEqual(['{"a":1}']);
    expect(split("2}\n")).toEqual(['{"b":2}']);
  });
});

describe("extractClaude", () => {
  it("pulls text from a content_block_delta stream event", () => {
    const line = JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hello" } },
    });
    expect(extractClaude(line)).toBe("Hello");
  });
  it("ignores the consolidated assistant message (deltas already cover it)", () => {
    const line = JSON.stringify({
      type: "assistant",
      message: { content: [{ type: "text", text: "dup" }] },
    });
    expect(extractClaude(line)).toBe("");
  });
  it("does not double text across deltas + final assistant message", () => {
    const lines = [
      JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", delta: { text: '{"a":' } } }),
      JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", delta: { text: "1}" } } }),
      JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: '{"a":1}' }] } }),
    ];
    expect(lines.map(extractClaude).join("")).toBe('{"a":1}');
  });
  it("ignores non-text events", () => {
    expect(extractClaude(JSON.stringify({ type: "system", subtype: "init" }))).toBe("");
    expect(extractClaude("not json")).toBe("");
  });
});

describe("extractGemini", () => {
  it("pulls text from an assistant message event", () => {
    const line = JSON.stringify({ type: "message", role: "assistant", content: "abc", delta: true });
    expect(extractGemini(line)).toBe("abc");
  });
  it("ignores the echoed user message", () => {
    const line = JSON.stringify({ type: "message", role: "user", content: "my prompt" });
    expect(extractGemini(line)).toBe("");
  });
  it("ignores init and result events", () => {
    expect(extractGemini(JSON.stringify({ type: "init", model: "auto" }))).toBe("");
    expect(extractGemini(JSON.stringify({ type: "result", status: "success" }))).toBe("");
  });
  it("ignores non-json", () => {
    expect(extractGemini("not json")).toBe("");
  });
});

describe("cleanCodex", () => {
  it("strips ANSI escapes and passes text through", () => {
    expect(cleanCodex("\x1b[32mhello\x1b[0m")).toBe("hello");
    expect(cleanCodex("[32mhello[0m")).toBe("hello");
  });
  it("drops codex log/preamble lines", () => {
    expect(cleanCodex("[2026-06-01T00:00:00] thinking...")).toBe("");
    expect(cleanCodex("workdir: /tmp")).toBe("");
  });
});

// Fixture-driven test — skipped unless real CLI output was captured (see plan Task 4).
describe("claude fixture (optional)", () => {
  const path = "tests/fixtures/claude.stream.txt";
  it.skipIf(!existsSync(path))("yields non-empty text from real output", () => {
    const raw = readFileSync(path, "utf8");
    const split = lineSplitter();
    const text = raw
      .split("\n")
      .flatMap((l) => split(l + "\n"))
      .map(extractClaude)
      .join("");
    expect(text.length).toBeGreaterThan(0);
  });
});
