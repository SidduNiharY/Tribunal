# Agent Debate Portal (Tribunal) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local Next.js web dashboard where Claude, Codex, and Gemini (via their native CLIs) debate a prompt over one rebuttal round, then collaboratively produce a single Verdict reporting what they agree on, disagree on, and why.

**Architecture:** Next.js App Router. A POST `/api/debate` route streams Server-Sent Events while an orchestrator runs four phases — R1 independent, R2 rebuttal, R3 verdict drafts, MERGE — by spawning each CLI as a subprocess (`child_process.spawn`). Per-CLI adapters normalize stdout into `{agent, round, text}` deltas. No API keys; each CLI runs on its own subscription quota. The client renders three live agent columns plus a bottom-dock Verdict.

**Tech Stack:** Next.js 15 (App Router) + TypeScript, Tailwind CSS, shadcn/ui, Vitest (unit tests), Node `child_process`. Local-only, port 4242.

**Build notes (from brainstorming):**
- Build on Opus 4.8 as far as the 5-hour window allows; phased with checkpoints. If the window gets tight, stop at the end of any task — each task ends on a green test + commit.
- **Live smoke test is DEFERRED.** All unit tests mock the CLIs (zero window cost). The one live end-to-end debate is run by the user later; steps are in the README (Task 21).
- Risk-ordered: the engine (adapters + orchestrator, Tasks 3–10) is proven before any styling (Tasks 14+).

---

## File Structure

```
agent-debate-portal/
  .env.local                      # PORT=4242, DEBATE_TIMEOUT_MS=180000
  package.json
  next.config.mjs
  tailwind.config.ts
  vitest.config.ts
  app/
    layout.tsx                    # root layout + fonts + globals
    globals.css                   # Tailwind + Arena theme tokens
    page.tsx                      # main screen (client): prompt, mode, pickers, columns, dock
    api/debate/route.ts           # POST → SSE; drives orchestrator
  lib/
    types.ts                      # AgentId, Mode, RoundId, StreamEvent, Verdict, DebateRecord
    prompts.ts                    # mode-aware templates for R1/R2/R3/merge
    orchestrator.ts               # phase sequencing, parallelism, failure handling, merge
    verdict.ts                    # parse/validate merge output → Verdict
    storage.ts                    # save/list/load debates in debates/
    sseClient.ts                  # client helper: consume SSE, dispatch events
    adapters/
      types.ts                    # AgentAdapter interface, parsing helpers' contracts
      parse.ts                    # pure stdout→text extractors per CLI
      claude.ts                   # claude -p adapter
      codex.ts                    # codex exec adapter
      gemini.ts                   # gemini -p adapter
      index.ts                    # registry: agentId → adapter factory
  components/
    Header.tsx                    # wordmark, mode toggle, model pickers, round indicator
    PromptBar.tsx                 # input pill + Debate button
    AgentColumn.tsx               # one column: rounds, streaming text, status
    VerdictDock.tsx               # bottom dock: pending → chips → expandable report
    HistoryDrawer.tsx             # list/reopen past debates
    QuotaBanner.tsx               # one-time warning about Claude window usage
  tests/
    prompts.test.ts
    adapters/parse.test.ts
    adapters/run.test.ts          # run() with injected fake spawn
    orchestrator.test.ts
    verdict.test.ts
    storage.test.ts
    fixtures/                     # recorded CLI output samples (filled in Task 4)
  debates/                        # git-ignored; created at runtime
```

**Boundaries:** pure logic (`parse.ts`, `prompts.ts`, `verdict.ts`, orchestrator sequencing) is unit-tested without spawning. `run()` takes an injected `spawnFn` so tests use a fake child process. UI components are presentational and driven by props/state.

---

## Phase 0 — Scaffold

### Task 0.1: Create the Next.js app + tooling

**Files:**
- Create: whole project skeleton, `vitest.config.ts`, `.env.local`

- [ ] **Step 1: Scaffold Next.js (TypeScript, Tailwind, App Router)**

Run from `~/Desktop/agent-debate-portal` (the dir already has `.git`, `.gitignore`, and `docs/`). Scaffold into a temp dir then move, to avoid create-next-app refusing a non-empty dir:

```bash
cd ~/Desktop && npx create-next-app@latest tribunal-tmp \
  --typescript --tailwind --app --eslint --src-dir=false \
  --import-alias "@/*" --no-turbopack --use-npm
# move generated files into the existing project, preserving git/docs
rsync -a --exclude='.git' --exclude='.gitignore' tribunal-tmp/ agent-debate-portal/
rm -rf tribunal-tmp
cd agent-debate-portal
```

- [ ] **Step 2: Add dev dependencies**

```bash
npm install -D vitest @vitejs/plugin-react
```

- [ ] **Step 3: Configure the dev port**

Edit `package.json` `scripts`:

```json
"scripts": {
  "dev": "next dev -p 4242",
  "build": "next build",
  "start": "next start -p 4242",
  "lint": "next lint",
  "test": "vitest run",
  "test:watch": "vitest"
}
```

- [ ] **Step 4: Create `.env.local`**

```
DEBATE_TIMEOUT_MS=180000
```

- [ ] **Step 5: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});
```

- [ ] **Step 6: Verify the app builds and dev server starts**

Run: `npm run build`
Expected: build completes without errors.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "chore: scaffold Next.js app on port 4242 with vitest"
```

---

### Task 0.2: Arena theme tokens

**Files:**
- Modify: `app/globals.css`

- [ ] **Step 1: Add Arena CSS variables and base styles**

Append to `app/globals.css` (keep the Tailwind directives at the top):

```css
:root {
  --bg: #0f0d17;
  --panel: #181426;
  --panel-border: #271f3a;
  --muted: #6f6883;
  --text: #e7e3f1;
  --claude: #d97757;
  --codex: #10a37f;
  --gemini-a: #4285f4;
  --gemini-b: #9b72cb;
}
html, body { background: var(--bg); color: var(--text); }
.gradient-wordmark {
  background: linear-gradient(90deg, var(--claude), var(--codex), var(--gemini-a));
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.verdict-border {
  background: linear-gradient(90deg, var(--claude), var(--codex), var(--gemini-a));
  padding: 1.5px; border-radius: 12px;
}
```

- [ ] **Step 2: Commit**

```bash
git add app/globals.css && git commit -m "style: add Arena theme tokens"
```

---

## Phase 1 — Core types & prompts (pure; no window cost)

### Task 1: Shared types

**Files:**
- Create: `lib/types.ts`

- [ ] **Step 1: Write the types**

```ts
// lib/types.ts
export type AgentId = "claude" | "codex" | "gemini";
export type Mode = "research" | "create";
export type RoundId = 1 | 2 | 3; // 1 independent, 2 rebuttal, 3 verdict draft
export type AgentStatus = "idle" | "thinking" | "streaming" | "done" | "unavailable";

export interface ModelSelection {
  claude?: string; codex?: string; gemini?: string;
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
  timestamp: string;          // ISO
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
```

- [ ] **Step 2: Commit**

```bash
git add lib/types.ts && git commit -m "feat: shared types"
```

---

### Task 2: Mode-aware prompt templates

**Files:**
- Create: `lib/prompts.ts`
- Test: `tests/prompts.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/prompts.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/prompts.ts`**

```ts
// lib/prompts.ts
import { AgentId, Mode } from "./types";

const NAME: Record<AgentId, string> = { claude: "Claude", codex: "Codex", gemini: "Gemini" };

function others(map: Partial<Record<AgentId, string>>): string {
  return Object.entries(map)
    .map(([id, ans]) => `### ${NAME[id as AgentId]}'s answer\n${ans}`)
    .join("\n\n");
}

export function round1Prompt(question: string, mode: Mode): string {
  if (mode === "create") {
    return `You are one of three expert AI agents asked to CREATE something.
Task: ${question}

Propose a concrete solution/design. Give your proposal and the rationale behind each key choice. Be specific and decisive.`;
  }
  return `You are one of three expert AI agents asked to RESEARCH a question.
Question: ${question}

Investigate and answer thoroughly. Give your reasoning, the evidence behind it, and a clear conclusion.`;
}

export function round2Prompt(question: string, mode: Mode, otherAnswers: Partial<Record<AgentId, string>>): string {
  return `The shared task was:
${question}

Two other expert agents answered. Review their answers:

${others(otherAnswers)}

Now: state clearly where you AGREE with them, where you DISAGREE and exactly WHY, and revise your own position if their points warrant it. Be specific about reasoning.`;
}

export function round3Prompt(question: string, allAnswers: Partial<Record<AgentId, string>>): string {
  return `The shared task was:
${question}

Here is the full debate so far (initial answers and rebuttals):

${others(allAnswers)}

Produce YOUR assessment of the group's conclusion: list the points the group AGREES on, the points where they still DISAGREE (and why each side holds its position), and a single bottom-line recommendation.`;
}

export function mergePrompt(
  question: string,
  presentAgents: AgentId[],
  drafts: Partial<Record<AgentId, string>>
): string {
  const names = presentAgents.map((a) => a).join(", ");
  return `You are the neutral synthesizer. The task was:
${question}

The following agents participated: ${names}. Each produced a verdict draft:

${others(drafts)}

Merge these into ONE final verdict. Respond with ONLY valid JSON (no prose, no code fences) in exactly this shape:
{
  "agreements": [{ "point": "string", "detail": "string" }],
  "disagreements": [{ "topic": "string", "positions": { ${presentAgents.map((a) => `"${a}": "string"`).join(", ")} } }],
  "bottomLine": "string"
}
Only include keys in "positions" for agents that participated (${names}).`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/prompts.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/prompts.ts tests/prompts.test.ts && git commit -m "feat: mode-aware debate prompts"
```

---

## Phase 2 — Adapters (highest risk; built and proven first)

### Task 3: Adapter interface + pure stdout parsers

The exact stream-json shapes differ per CLI and per installed version. We isolate all parsing into pure functions tested against fixtures. Defaults below match the documented formats; Task 4 captures real samples and you adjust field paths if the installed version differs.

**Files:**
- Create: `lib/adapters/types.ts`, `lib/adapters/parse.ts`
- Test: `tests/adapters/parse.test.ts`

- [ ] **Step 1: Write the adapter contract**

```ts
// lib/adapters/types.ts
import { AgentId } from "../types";

export interface SpawnLike {
  (command: string, args: string[]): {
    stdout: { on(ev: "data", cb: (chunk: Buffer | string) => void): void };
    stderr: { on(ev: "data", cb: (chunk: Buffer | string) => void): void };
    on(ev: "close", cb: (code: number | null) => void): void;
    on(ev: "error", cb: (err: Error) => void): void;
    kill(signal?: string): void;
  };
}

export interface RunOptions {
  prompt: string;
  model?: string;
  timeoutMs: number;
  onDelta: (text: string) => void;
  spawnFn?: SpawnLike; // injectable for tests; defaults to node child_process.spawn
}

export interface AgentAdapter {
  id: AgentId;
  command: string;
  buildArgs(prompt: string, model?: string): string[];
  /** Stateful line parser: feed raw stdout chunks, returns text deltas to emit. */
  createParser(): (chunk: string) => string[];
  run(opts: RunOptions): Promise<string>;
}
```

- [ ] **Step 2: Write the failing test for parsers**

```ts
// tests/adapters/parse.test.ts
import { describe, it, expect } from "vitest";
import { extractClaude, extractGemini, cleanCodex, lineSplitter } from "@/lib/adapters/parse";

describe("lineSplitter", () => {
  it("buffers partial lines across chunks", () => {
    const split = lineSplitter();
    expect(split('{"a":1}\n{"b":')).toEqual(['{"a":1}']);
    expect(split('2}\n')).toEqual(['{"b":2}']);
  });
});

describe("extractClaude", () => {
  it("pulls text from a content_block_delta stream event", () => {
    const line = JSON.stringify({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hello" } } });
    expect(extractClaude(line)).toBe("Hello");
  });
  it("pulls text from a full assistant message", () => {
    const line = JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "Hi there" }] } });
    expect(extractClaude(line)).toBe("Hi there");
  });
  it("ignores non-text events", () => {
    expect(extractClaude(JSON.stringify({ type: "system", subtype: "init" }))).toBe("");
    expect(extractClaude("not json")).toBe("");
  });
});

describe("extractGemini", () => {
  it("pulls text from a content event", () => {
    expect(extractGemini(JSON.stringify({ type: "content", content: "abc" }))).toBe("abc");
  });
  it("pulls text from candidates parts", () => {
    const line = JSON.stringify({ candidates: [{ content: { parts: [{ text: "xyz" }] } }] });
    expect(extractGemini(line)).toBe("xyz");
  });
  it("ignores non-text", () => {
    expect(extractGemini("not json")).toBe("");
  });
});

describe("cleanCodex", () => {
  it("strips ANSI escapes and passes text through", () => {
    expect(cleanCodex("[32mhello[0m")).toBe("hello");
  });
  it("drops codex log/preamble lines", () => {
    expect(cleanCodex("[2026-06-01T00:00:00] thinking...")).toBe("");
    expect(cleanCodex("workdir: /tmp")).toBe("");
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- tests/adapters/parse.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 4: Implement `lib/adapters/parse.ts`**

```ts
// lib/adapters/parse.ts

/** Returns a stateful splitter that yields only complete lines, buffering the remainder. */
export function lineSplitter(): (chunk: string) => string[] {
  let buf = "";
  return (chunk: string) => {
    buf += chunk;
    const parts = buf.split("\n");
    buf = parts.pop() ?? "";
    return parts.map((l) => l.trim()).filter(Boolean);
  };
}

function tryParse(line: string): any | null {
  try { return JSON.parse(line); } catch { return null; }
}

/** Claude `--output-format stream-json --include-partial-messages`. */
export function extractClaude(line: string): string {
  const o = tryParse(line);
  if (!o) return "";
  if (o.type === "stream_event" && o.event?.type === "content_block_delta") {
    return o.event.delta?.text ?? "";
  }
  if (o.type === "content_block_delta") return o.delta?.text ?? "";
  if (o.type === "assistant" && Array.isArray(o.message?.content)) {
    return o.message.content.filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  }
  return "";
}

/** Gemini `-o stream-json`. Defensive across shapes. */
export function extractGemini(line: string): string {
  const o = tryParse(line);
  if (!o) return "";
  if (typeof o.content === "string") return o.content;
  if (typeof o.text === "string") return o.text;
  if (typeof o.response === "string") return o.response;
  const parts = o.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) return parts.map((p: any) => p.text ?? "").join("");
  return "";
}

const ANSI = /\[[0-9;]*m/g;
const CODEX_NOISE = /^(\[\d{4}-|workdir:|model:|provider:|approval:|sandbox:|tokens used|thinking)/i;

/** Codex `exec` prints human-readable output; strip ANSI + known log lines. */
export function cleanCodex(line: string): string {
  const s = line.replace(ANSI, "").trim();
  if (!s) return "";
  if (CODEX_NOISE.test(s)) return "";
  return s;
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- tests/adapters/parse.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/adapters/types.ts lib/adapters/parse.ts tests/adapters/parse.test.ts
git commit -m "feat: adapter contract + pure stdout parsers"
```

---

### Task 4: Capture real CLI output fixtures (tiny window cost)

This is the one place we touch the live CLIs during the build, with a trivial prompt (a few tokens). It validates the parsers against reality. **If you are conserving the window, you may skip this task and rely on the documented formats in Task 3 — but then confirm formats during the user's live smoke (Task 21) and adjust `parse.ts` if needed.**

**Files:**
- Create: `tests/fixtures/claude.stream.txt`, `tests/fixtures/gemini.stream.txt`, `tests/fixtures/codex.out.txt`

- [ ] **Step 1: Capture one sample per CLI**

```bash
mkdir -p tests/fixtures
claude -p "Say the single word: ping" --output-format stream-json --include-partial-messages --verbose > tests/fixtures/claude.stream.txt 2>/dev/null || true
gemini -p "Say the single word: ping" -o stream-json > tests/fixtures/gemini.stream.txt 2>/dev/null || true
codex exec "Say the single word: ping" > tests/fixtures/codex.out.txt 2>/dev/null || true
```

- [ ] **Step 2: Inspect each fixture and reconcile with `parse.ts`**

Read each file. For Claude/Gemini, confirm which JSON event carries the assistant text and that `extractClaude`/`extractGemini` pull it; adjust the field paths if the installed version differs. For Codex, confirm `cleanCodex` keeps the answer line(s) and drops log noise; extend `CODEX_NOISE` if needed.

- [ ] **Step 3: Add a fixture-driven test**

```ts
// append to tests/adapters/parse.test.ts
import { readFileSync, existsSync } from "node:fs";
import { lineSplitter as ls } from "@/lib/adapters/parse";
import { extractClaude as ec } from "@/lib/adapters/parse";

describe("claude fixture", () => {
  it.skipIf(!existsSync("tests/fixtures/claude.stream.txt"))("yields non-empty text from real output", () => {
    const raw = readFileSync("tests/fixtures/claude.stream.txt", "utf8");
    const split = ls();
    const text = raw.split("\n").flatMap((l) => split(l + "\n")).map(ec).join("");
    expect(text.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 4: Run tests**

Run: `npm test -- tests/adapters/parse.test.ts`
Expected: PASS (fixture test skips if file absent).

- [ ] **Step 5: Commit**

```bash
git add tests/fixtures tests/adapters/parse.test.ts
git commit -m "test: capture real CLI output fixtures + reconcile parsers"
```

---

### Task 5: `run()` over an injected spawn (shared adapter runner)

**Files:**
- Create: `lib/adapters/run.ts`
- Test: `tests/adapters/run.test.ts`

- [ ] **Step 1: Write the failing test (fake spawn)**

```ts
// tests/adapters/run.test.ts
import { describe, it, expect, vi } from "vitest";
import { runCli } from "@/lib/adapters/run";
import { lineSplitter, extractClaude } from "@/lib/adapters/parse";

function fakeSpawn(lines: string[], code = 0, delayMs = 0) {
  return () => {
    const handlers: any = {};
    const child = {
      stdout: { on: (_: string, cb: any) => (handlers.data = cb) },
      stderr: { on: (_: string, _cb: any) => {} },
      on: (ev: string, cb: any) => { handlers[ev] = cb; },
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
      command: "claude", args: ["-p", "x"], timeoutMs: 1000,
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
    await expect(runCli({
      command: "claude", args: [], timeoutMs: 1000, createParser: parserFactory,
      onDelta: () => {}, spawnFn: fakeSpawn([], 1),
    })).rejects.toThrow(/exit/i);
  });

  it("rejects and kills on timeout", async () => {
    await expect(runCli({
      command: "claude", args: [], timeoutMs: 10, createParser: parserFactory,
      onDelta: () => {}, spawnFn: fakeSpawn(["x"], 0, 50),
    })).rejects.toThrow(/timeout/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/adapters/run.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/adapters/run.ts`**

```ts
// lib/adapters/run.ts
import { spawn as nodeSpawn } from "node:child_process";
import { SpawnLike } from "./types";

export interface RunCliOptions {
  command: string;
  args: string[];
  timeoutMs: number;
  createParser: () => (chunk: string) => string[];
  onDelta: (text: string) => void;
  spawnFn?: SpawnLike;
}

export function runCli(opts: RunCliOptions): Promise<string> {
  const spawnFn: SpawnLike = opts.spawnFn ?? (nodeSpawn as unknown as SpawnLike);
  const parse = opts.createParser();
  let full = "";
  return new Promise<string>((resolve, reject) => {
    const child = spawnFn(opts.command, opts.args);
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`timeout after ${opts.timeoutMs}ms`));
    }, opts.timeoutMs);

    child.stdout.on("data", (chunk) => {
      for (const text of parse(chunk.toString())) {
        full += text;
        opts.onDelta(text);
      }
    });
    child.on("error", (err) => { clearTimeout(timer); reject(err); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 || code === null) resolve(full);
      else reject(new Error(`${opts.command} exited with code ${code}`));
    });
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/adapters/run.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/adapters/run.ts tests/adapters/run.test.ts
git commit -m "feat: shared CLI runner with timeout + injectable spawn"
```

---

### Task 6: The three adapters + registry

**Files:**
- Create: `lib/adapters/claude.ts`, `lib/adapters/codex.ts`, `lib/adapters/gemini.ts`, `lib/adapters/index.ts`
- Test: extend `tests/adapters/run.test.ts` with `buildArgs` assertions

- [ ] **Step 1: Write the failing test for buildArgs**

```ts
// append to tests/adapters/run.test.ts
import { claudeAdapter } from "@/lib/adapters/claude";
import { codexAdapter } from "@/lib/adapters/codex";
import { geminiAdapter } from "@/lib/adapters/gemini";
import { getAdapter } from "@/lib/adapters";

describe("buildArgs", () => {
  it("claude includes print + stream-json + model", () => {
    const a = claudeAdapter.buildArgs("hello", "opus");
    expect(a).toContain("-p"); expect(a).toContain("hello");
    expect(a).toContain("stream-json"); expect(a).toContain("opus");
  });
  it("codex uses exec + model override when given", () => {
    const a = codexAdapter.buildArgs("hello", "gpt-5");
    expect(a[0]).toBe("exec");
    expect(a.join(" ")).toContain("model=gpt-5");
  });
  it("gemini includes -p and -o stream-json", () => {
    const a = geminiAdapter.buildArgs("hello", "gemini-2.5-pro");
    expect(a).toContain("-p"); expect(a).toContain("stream-json");
    expect(a).toContain("gemini-2.5-pro");
  });
  it("registry resolves all three", () => {
    expect(getAdapter("claude").id).toBe("claude");
    expect(getAdapter("codex").id).toBe("codex");
    expect(getAdapter("gemini").id).toBe("gemini");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/adapters/run.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement the three adapters**

```ts
// lib/adapters/claude.ts
import { AgentAdapter, RunOptions } from "./types";
import { lineSplitter, extractClaude } from "./parse";
import { runCli } from "./run";

export const claudeAdapter: AgentAdapter = {
  id: "claude",
  command: "claude",
  buildArgs(prompt, model) {
    const args = ["-p", prompt, "--output-format", "stream-json", "--include-partial-messages", "--verbose"];
    if (model) args.push("--model", model);
    return args;
  },
  createParser() {
    const split = lineSplitter();
    return (chunk: string) => split(chunk).map(extractClaude).filter(Boolean);
  },
  run(opts: RunOptions) {
    return runCli({ command: this.command, args: this.buildArgs(opts.prompt, opts.model),
      timeoutMs: opts.timeoutMs, createParser: this.createParser, onDelta: opts.onDelta, spawnFn: opts.spawnFn });
  },
};
```

```ts
// lib/adapters/codex.ts
import { AgentAdapter, RunOptions } from "./types";
import { lineSplitter, cleanCodex } from "./parse";
import { runCli } from "./run";

export const codexAdapter: AgentAdapter = {
  id: "codex",
  command: "codex",
  buildArgs(prompt, model) {
    const args = ["exec"];
    if (model) args.push("-c", `model=${model}`);
    args.push(prompt);
    return args;
  },
  createParser() {
    const split = lineSplitter();
    return (chunk: string) => split(chunk).map(cleanCodex).filter(Boolean).map((l) => l + "\n");
  },
  run(opts: RunOptions) {
    return runCli({ command: this.command, args: this.buildArgs(opts.prompt, opts.model),
      timeoutMs: opts.timeoutMs, createParser: this.createParser, onDelta: opts.onDelta, spawnFn: opts.spawnFn });
  },
};
```

```ts
// lib/adapters/gemini.ts
import { AgentAdapter, RunOptions } from "./types";
import { lineSplitter, extractGemini } from "./parse";
import { runCli } from "./run";

export const geminiAdapter: AgentAdapter = {
  id: "gemini",
  command: "gemini",
  buildArgs(prompt, model) {
    const args = ["-p", prompt, "-o", "stream-json"];
    if (model) args.push("-m", model);
    return args;
  },
  createParser() {
    const split = lineSplitter();
    return (chunk: string) => split(chunk).map(extractGemini).filter(Boolean);
  },
  run(opts: RunOptions) {
    return runCli({ command: this.command, args: this.buildArgs(opts.prompt, opts.model),
      timeoutMs: opts.timeoutMs, createParser: this.createParser, onDelta: opts.onDelta, spawnFn: opts.spawnFn });
  },
};
```

```ts
// lib/adapters/index.ts
import { AgentId } from "../types";
import { AgentAdapter } from "./types";
import { claudeAdapter } from "./claude";
import { codexAdapter } from "./codex";
import { geminiAdapter } from "./gemini";

const REGISTRY: Record<AgentId, AgentAdapter> = {
  claude: claudeAdapter, codex: codexAdapter, gemini: geminiAdapter,
};
export function getAdapter(id: AgentId): AgentAdapter { return REGISTRY[id]; }
export { claudeAdapter, codexAdapter, geminiAdapter };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/adapters/run.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/adapters/claude.ts lib/adapters/codex.ts lib/adapters/gemini.ts lib/adapters/index.ts tests/adapters/run.test.ts
git commit -m "feat: claude/codex/gemini adapters + registry"
```

---

## Phase 3 — Orchestrator

### Task 7: Orchestrator phase sequencing + failure handling

The orchestrator is generator-like: it takes a callback `emit(event)` and an injectable `runAgent` function (so tests don't spawn). It runs R1→R2→R3→MERGE, handles drop-outs, and aborts under 2 survivors.

**Files:**
- Create: `lib/orchestrator.ts`
- Test: `tests/orchestrator.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/orchestrator.test.ts
import { describe, it, expect, vi } from "vitest";
import { runDebate, RunAgentFn } from "@/lib/orchestrator";
import { StreamEvent, AgentId, RoundId } from "@/lib/types";

// fake runAgent: returns a canned answer per (agent, round); can simulate failure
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
      prompt: "Q", mode: "research",
      models: { synthesizer: "claude" },
      timeoutMs: 1000, runAgent: makeRunAgent(), mergeFn, emit,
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
      prompt: "Q", mode: "research", models: { synthesizer: "claude" },
      timeoutMs: 1000, runAgent: makeRunAgent({ gemini: 1 }), mergeFn, emit,
    });
    expect(rec.survivors.sort()).toEqual(["claude", "codex"]);
    expect(events.some((e) => e.type === "error" && (e as any).agent === "gemini")).toBe(true);
    // gemini must not appear in R2 deltas
    const r2 = events.filter((e) => e.type === "delta" && (e as any).round === 2).map((e: any) => e.agent);
    expect(r2).not.toContain("gemini");
  });

  it("aborts when fewer than 2 survive R1", async () => {
    const { emit, events } = collect();
    const mergeFn = vi.fn();
    await expect(runDebate({
      prompt: "Q", mode: "research", models: { synthesizer: "claude" },
      timeoutMs: 1000, runAgent: makeRunAgent({ codex: 1, gemini: 1 }), mergeFn, emit,
    })).rejects.toThrow(/at least 2/i);
    expect(mergeFn).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/orchestrator.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/orchestrator.ts`**

```ts
// lib/orchestrator.ts
import { AgentId, Mode, RoundId, StreamEvent, Verdict, DebateRecord, ModelSelection, ALL_AGENTS } from "./types";
import { round1Prompt, round2Prompt, round3Prompt } from "./prompts";

export type RunAgentFn = (args: {
  agent: AgentId; round: RoundId; prompt: string; model?: string;
  timeoutMs: number; onDelta: (t: string) => void;
}) => Promise<string>;

export type MergeFn = (args: {
  prompt: string; survivors: AgentId[]; drafts: Partial<Record<AgentId, string>>;
  synthesizer: AgentId; model?: string; timeoutMs: number; onDelta: (t: string) => void;
}) => Promise<Verdict>;

export interface RunDebateOptions {
  prompt: string; mode: Mode; models: ModelSelection; timeoutMs: number;
  runAgent: RunAgentFn; mergeFn: MergeFn; emit: (e: StreamEvent) => void;
}

async function runPhase(
  round: RoundId, agents: AgentId[], promptFor: (a: AgentId) => string,
  o: RunDebateOptions
): Promise<Partial<Record<AgentId, string>>> {
  o.emit({ type: "round-start", round });
  const results: Partial<Record<AgentId, string>> = {};
  await Promise.all(agents.map(async (agent) => {
    o.emit({ type: "status", agent, status: "streaming" });
    try {
      const text = await o.runAgent({
        agent, round, prompt: promptFor(agent),
        model: (o.models as any)[agent], timeoutMs: o.timeoutMs,
        onDelta: (t) => o.emit({ type: "delta", agent, round, text: t }),
      });
      results[agent] = text;
      o.emit({ type: "status", agent, status: "done" });
    } catch (err: any) {
      o.emit({ type: "status", agent, status: "unavailable" });
      o.emit({ type: "error", agent, message: err?.message ?? "failed" });
    }
  }));
  o.emit({ type: "round-end", round });
  return results;
}

export async function runDebate(o: RunDebateOptions): Promise<DebateRecord> {
  // R1 — independent
  const r1 = await runPhase(1, ALL_AGENTS, () => round1Prompt(o.prompt, o.mode), o);
  let survivors = ALL_AGENTS.filter((a) => r1[a]);
  if (survivors.length < 2) throw new Error("Debate needs at least 2 agents; too many failed in round 1.");

  // R2 — rebuttal (each sees the others' R1)
  const r2 = await runPhase(2, survivors, (a) => {
    const others = Object.fromEntries(survivors.filter((x) => x !== a).map((x) => [x, r1[x]!]));
    return round2Prompt(o.prompt, o.mode, others);
  }, o);
  survivors = survivors.filter((a) => r2[a] ?? r1[a]); // keep if either round produced text
  if (survivors.length < 2) throw new Error("Debate needs at least 2 agents; too many failed in round 2.");

  // R3 — verdict draft (each sees full debate)
  const r3 = await runPhase(3, survivors, (a) => {
    const all = Object.fromEntries(survivors.map((x) => [x, `${r1[x] ?? ""}\n\n${r2[x] ?? ""}`]));
    return round3Prompt(o.prompt, all);
  }, o);
  const draftAgents = survivors.filter((a) => r3[a]);
  if (draftAgents.length < 2) throw new Error("Debate needs at least 2 verdict drafts.");

  // MERGE
  const drafts = Object.fromEntries(draftAgents.map((a) => [a, r3[a]!]));
  o.emit({ type: "status", agent: o.models.synthesizer, status: "thinking" });
  const verdict = await o.mergeFn({
    prompt: o.prompt, survivors: draftAgents, drafts, synthesizer: o.models.synthesizer,
    model: (o.models as any)[o.models.synthesizer], timeoutMs: o.timeoutMs, onDelta: () => {},
  });
  o.emit({ type: "verdict", verdict });

  const record: DebateRecord = {
    id: `${Date.now()}`, timestamp: new Date().toISOString(),
    prompt: o.prompt, mode: o.mode, models: o.models, survivors: draftAgents,
    rounds: { r1, r2, r3 }, verdict,
  };
  o.emit({ type: "done", record });
  return record;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/orchestrator.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/orchestrator.ts tests/orchestrator.test.ts
git commit -m "feat: debate orchestrator (R1-R2-R3-merge, failure handling)"
```

---

## Phase 4 — Verdict parsing & storage

### Task 8: Verdict parsing/validation

**Files:**
- Create: `lib/verdict.ts`
- Test: `tests/verdict.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/verdict.test.ts
import { describe, it, expect } from "vitest";
import { parseVerdict } from "@/lib/verdict";

describe("parseVerdict", () => {
  it("parses clean JSON", () => {
    const v = parseVerdict('{"agreements":[{"point":"p","detail":"d"}],"disagreements":[],"bottomLine":"b"}');
    expect(v.bottomLine).toBe("b");
    expect(v.agreements[0].point).toBe("p");
  });
  it("strips code fences", () => {
    const v = parseVerdict('```json\n{"agreements":[],"disagreements":[],"bottomLine":"x"}\n```');
    expect(v.bottomLine).toBe("x");
  });
  it("extracts the first JSON object from surrounding prose", () => {
    const v = parseVerdict('Here is the verdict: {"agreements":[],"disagreements":[],"bottomLine":"y"} Done.');
    expect(v.bottomLine).toBe("y");
  });
  it("falls back to a bottomLine-only verdict when JSON is unparseable", () => {
    const v = parseVerdict("the models mostly agreed on the plan");
    expect(v.agreements).toEqual([]);
    expect(v.disagreements).toEqual([]);
    expect(v.bottomLine).toContain("mostly agreed");
  });
  it("coerces missing arrays to empty", () => {
    const v = parseVerdict('{"bottomLine":"z"}');
    expect(v.agreements).toEqual([]);
    expect(v.disagreements).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/verdict.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `lib/verdict.ts`**

```ts
// lib/verdict.ts
import { Verdict } from "./types";

const EMPTY: Verdict = { agreements: [], disagreements: [], bottomLine: "" };

function extractJson(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  return body.slice(start, end + 1);
}

export function parseVerdict(raw: string): Verdict {
  const json = extractJson(raw);
  if (json) {
    try {
      const o = JSON.parse(json);
      return {
        agreements: Array.isArray(o.agreements) ? o.agreements : [],
        disagreements: Array.isArray(o.disagreements) ? o.disagreements : [],
        bottomLine: typeof o.bottomLine === "string" ? o.bottomLine : "",
      };
    } catch { /* fall through */ }
  }
  return { ...EMPTY, bottomLine: raw.trim().slice(0, 2000) };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/verdict.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/verdict.ts tests/verdict.test.ts && git commit -m "feat: robust verdict JSON parsing"
```

---

### Task 9: Debate storage

**Files:**
- Create: `lib/storage.ts`
- Test: `tests/storage.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/storage.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { saveDebate, listDebates, loadDebate } from "@/lib/storage";
import { DebateRecord } from "@/lib/types";

let dir: string;
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), "deb-")); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

const rec: DebateRecord = {
  id: "123", timestamp: "2026-06-01T00:00:00.000Z", prompt: "Q", mode: "research",
  models: { synthesizer: "claude" }, survivors: ["claude", "codex"],
  rounds: { r1: {}, r2: {}, r3: {} }, verdict: { agreements: [], disagreements: [], bottomLine: "b" },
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/storage.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `lib/storage.ts`**

```ts
// lib/storage.ts
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DebateRecord } from "./types";

const DEFAULT_DIR = path.join(process.cwd(), "debates");

export function saveDebate(rec: DebateRecord, dir = DEFAULT_DIR): string {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${rec.timestamp.replace(/[:.]/g, "-")}_${rec.id}.json`);
  writeFileSync(file, JSON.stringify(rec, null, 2), "utf8");
  return file;
}

export interface DebateSummary { id: string; timestamp: string; prompt: string; mode: string; }

export function listDebates(dir = DEFAULT_DIR): DebateSummary[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => {
    const r = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as DebateRecord;
    return { id: r.id, timestamp: r.timestamp, prompt: r.prompt, mode: r.mode };
  }).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function loadDebate(id: string, dir = DEFAULT_DIR): DebateRecord | null {
  if (!existsSync(dir)) return null;
  const match = readdirSync(dir).find((f) => f.includes(`_${id}.json`));
  if (!match) return null;
  return JSON.parse(readFileSync(path.join(dir, match), "utf8")) as DebateRecord;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/storage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/storage.ts tests/storage.test.ts && git commit -m "feat: debate JSON storage (save/list/load)"
```

---

## Phase 5 — API route (SSE) — engine end-to-end

### Task 10: `/api/debate` streaming route + real merge wiring

This wires real adapters into the orchestrator and streams SSE. The merge function calls the synthesizer adapter and parses its output via `parseVerdict`.

**Files:**
- Create: `app/api/debate/route.ts`, `lib/realAgents.ts`

- [ ] **Step 1: Implement `lib/realAgents.ts` (binds adapters to orchestrator fns)**

```ts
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
    prompt: mergePrompt(prompt, survivors, drafts), model, timeoutMs, onDelta: () => {},
  });
  return parseVerdict(text);
};

export { saveDebate };
```

- [ ] **Step 2: Implement the SSE route**

```ts
// app/api/debate/route.ts
import { NextRequest } from "next/server";
import { runDebate } from "@/lib/orchestrator";
import { realRunAgent, realMerge, saveDebate } from "@/lib/realAgents";
import { StreamEvent, Mode, ModelSelection } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const prompt: string = body.prompt ?? "";
  const mode: Mode = body.mode === "create" ? "create" : "research";
  const models: ModelSelection = { synthesizer: "claude", ...(body.models ?? {}) };
  const timeoutMs = Number(process.env.DEBATE_TIMEOUT_MS ?? 180000);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: StreamEvent) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
      try {
        const record = await runDebate({
          prompt, mode, models, timeoutMs,
          runAgent: realRunAgent, mergeFn: realMerge, emit: send,
        });
        try { saveDebate(record); } catch { /* non-fatal */ }
      } catch (err: any) {
        send({ type: "error", message: err?.message ?? "debate failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
  });
}
```

- [ ] **Step 3: Type-check / build**

Run: `npm run build`
Expected: compiles without type errors. (No live test here — that's the deferred smoke.)

- [ ] **Step 4: Commit**

```bash
git add app/api/debate/route.ts lib/realAgents.ts
git commit -m "feat: SSE debate route wiring real adapters + merge"
```

**CHECKPOINT — the engine is complete and unit-tested.** If the window is running low, stop here. The remaining tasks are UI only.

---

## Phase 6 — UI (Arena)

> UI components are presentational and visually verified during the user's live smoke (Task 21). Where a pure helper exists (e.g. status reducer), it is unit-tested. Build the dev server with `npm run dev` and open http://localhost:4242 to eyeball as you go (rendering the page does NOT call the CLIs until you click Debate).

### Task 11: SSE client helper + page state reducer

**Files:**
- Create: `lib/sseClient.ts`
- Test: `tests/sse-reducer.test.ts` (pure reducer only)

- [ ] **Step 1: Write the failing test for the reducer**

```ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/sse-reducer.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `lib/sseClient.ts`**

```ts
// lib/sseClient.ts
import { AgentId, AgentStatus, RoundId, StreamEvent, Verdict, ALL_AGENTS } from "./types";

export interface DebateState {
  round: RoundId | 0;
  status: Record<AgentId, AgentStatus>;
  text: Record<AgentId, Record<RoundId, string>>;
  verdict: Verdict | null;
  error: string | null;
  running: boolean;
}

export function initialDebateState(): DebateState {
  const status = Object.fromEntries(ALL_AGENTS.map((a) => [a, "idle"])) as Record<AgentId, AgentStatus>;
  const text = Object.fromEntries(ALL_AGENTS.map((a) => [a, { 1: "", 2: "", 3: "" }])) as DebateState["text"];
  return { round: 0, status, text, verdict: null, error: null, running: false };
}

export function debateReducer(s: DebateState, e: StreamEvent): DebateState {
  switch (e.type) {
    case "round-start": return { ...s, round: e.round };
    case "status": return { ...s, status: { ...s.status, [e.agent]: e.status } };
    case "delta": {
      const agent = s.text[e.agent];
      return { ...s, text: { ...s.text, [e.agent]: { ...agent, [e.round]: agent[e.round] + e.text } } };
    }
    case "verdict": return { ...s, verdict: e.verdict };
    case "error": return { ...s, error: e.message };
    case "done": return { ...s, running: false };
    default: return s;
  }
}

/** Streams the POST SSE response, dispatching each event. */
export async function streamDebate(
  body: unknown, onEvent: (e: StreamEvent) => void, signal?: AbortSignal
): Promise<void> {
  const res = await fetch("/api/debate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal,
  });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const frames = buf.split("\n\n");
    buf = frames.pop() ?? "";
    for (const f of frames) {
      const line = f.split("\n").find((l) => l.startsWith("data: "));
      if (line) onEvent(JSON.parse(line.slice(6)) as StreamEvent);
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/sse-reducer.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/sseClient.ts tests/sse-reducer.test.ts
git commit -m "feat: SSE client + debate state reducer"
```

---

### Task 12: AgentColumn component

**Files:**
- Create: `components/AgentColumn.tsx`

- [ ] **Step 1: Implement the component**

```tsx
// components/AgentColumn.tsx
"use client";
import { AgentId, AgentStatus, RoundId } from "@/lib/types";

const META: Record<AgentId, { name: string; grad: string; color: string }> = {
  claude: { name: "CLAUDE", grad: "from-[#d97757] to-[#b8453a]", color: "#d97757" },
  codex:  { name: "CODEX",  grad: "from-[#10a37f] to-[#0a7d60]", color: "#10a37f" },
  gemini: { name: "GEMINI", grad: "from-[#4285f4] to-[#9b72cb]", color: "#4285f4" },
};
const ROUND_LABEL: Record<RoundId, string> = { 1: "ROUND 1 · OPENING", 2: "ROUND 2 · REBUTTAL", 3: "ROUND 3 · VERDICT DRAFT" };

export function AgentColumn({ id, model, status, text, activeRound }: {
  id: AgentId; model?: string; status: AgentStatus;
  text: Record<RoundId, string>; activeRound: RoundId | 0;
}) {
  const m = META[id];
  const dim = status === "unavailable";
  return (
    <div className={`rounded-xl overflow-hidden border bg-[var(--panel)] ${dim ? "opacity-50" : ""}`}
         style={{ borderColor: status === "streaming" ? m.color : "var(--panel-border)" }}>
      <div className={`bg-gradient-to-br ${m.grad} px-3 py-2 flex items-center justify-between`}>
        <span className="text-white text-xs font-extrabold tracking-wide">{m.name}</span>
        <span className="text-white/80 text-[10px] bg-black/20 rounded px-1.5 py-0.5">{model ?? "default"}</span>
      </div>
      <div className="p-3 space-y-3 text-sm">
        {status === "unavailable" && <p className="text-red-400 text-xs">● unavailable — dropped from debate</p>}
        {([1, 2, 3] as RoundId[]).map((r) => (
          (text[r] || activeRound === r) && (
            <div key={r}>
              <div className="text-[10px] tracking-wider mb-1" style={{ color: activeRound === r ? m.color : "var(--muted)" }}>
                {ROUND_LABEL[r]}{activeRound === r && status === "streaming" ? " ●" : ""}
              </div>
              <p className="whitespace-pre-wrap text-[var(--text)]/90 leading-relaxed">{text[r]}</p>
            </div>
          )
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/AgentColumn.tsx && git commit -m "feat: AgentColumn component"
```

---

### Task 13: VerdictDock component

**Files:**
- Create: `components/VerdictDock.tsx`

- [ ] **Step 1: Implement the component**

```tsx
// components/VerdictDock.tsx
"use client";
import { useState } from "react";
import { Verdict, RoundId } from "@/lib/types";

export function VerdictDock({ verdict, round, running }: {
  verdict: Verdict | null; round: RoundId | 0; running: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="verdict-border">
      <div className="bg-[#120f1c] rounded-[11px] p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-white text-xs font-extrabold tracking-wide">⚖ THE VERDICT</span>
          <span className="text-[var(--muted)] text-[10px]">
            {verdict ? "final" : running ? `forming — round ${round || 1} of 3…` : "run a debate to see the verdict"}
          </span>
        </div>
        {!verdict ? (
          <div className="h-2 rounded bg-[#241d36] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#d97757] via-[#10a37f] to-[#4285f4] transition-all"
                 style={{ width: `${(Number(round) / 3) * 100}%` }} />
          </div>
        ) : (
          <>
            <div className="flex gap-2 flex-wrap">
              <span className="text-[#0a0e16] bg-[#34d399] rounded-full px-2.5 py-0.5 text-[11px] font-bold">✓ Agreements {verdict.agreements.length}</span>
              <span className="text-[#0a0e16] bg-[#f59e0b] rounded-full px-2.5 py-0.5 text-[11px] font-bold">✗ Disagreements {verdict.disagreements.length}</span>
              <button onClick={() => setOpen((v) => !v)} className="text-[var(--text)] border border-[var(--panel-border)] rounded-full px-2.5 py-0.5 text-[11px]">
                {open ? "Hide" : "View full verdict →"}
              </button>
            </div>
            {open && (
              <div className="mt-3 space-y-4 text-sm max-h-[40vh] overflow-auto">
                <section>
                  <h4 className="text-[#34d399] font-bold mb-1">Agreements</h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {verdict.agreements.map((a, i) => <li key={i}><b>{a.point}.</b> {a.detail}</li>)}
                  </ul>
                </section>
                <section>
                  <h4 className="text-[#f59e0b] font-bold mb-1">Disagreements</h4>
                  {verdict.disagreements.map((d, i) => (
                    <div key={i} className="mb-2">
                      <div className="font-semibold">{d.topic}</div>
                      <ul className="pl-3 text-[var(--text)]/80">
                        {Object.entries(d.positions).map(([ag, pos]) => <li key={ag}><span className="uppercase text-xs">{ag}</span>: {pos}</li>)}
                      </ul>
                    </div>
                  ))}
                </section>
                <section>
                  <h4 className="text-white font-bold mb-1">Bottom line</h4>
                  <p className="text-[var(--text)]/90">{verdict.bottomLine}</p>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/VerdictDock.tsx && git commit -m "feat: VerdictDock (pending bar + expandable report)"
```

---

### Task 14: Header + PromptBar + QuotaBanner

**Files:**
- Create: `components/Header.tsx`, `components/PromptBar.tsx`, `components/QuotaBanner.tsx`

- [ ] **Step 1: Implement Header**

```tsx
// components/Header.tsx
"use client";
import { AgentId, Mode, ModelSelection, RoundId } from "@/lib/types";

const MODELS: Record<AgentId, string[]> = {
  claude: ["opus", "sonnet"],
  codex: ["gpt-5", "gpt-5-mini"],
  gemini: ["gemini-2.5-pro", "gemini-2.5-flash"],
};

export function Header({ mode, setMode, models, setModels, round, running }: {
  mode: Mode; setMode: (m: Mode) => void;
  models: ModelSelection; setModels: (m: ModelSelection) => void;
  round: RoundId | 0; running: boolean;
}) {
  return (
    <header className="flex items-center justify-between px-4 py-3 border-b border-[var(--panel-border)]">
      <span className="text-base font-extrabold tracking-widest gradient-wordmark">⚔ TRIBUNAL</span>
      <div className="flex items-center gap-3">
        <div className="flex gap-1 bg-[var(--panel)] rounded-full p-0.5 text-xs">
          {(["research", "create"] as Mode[]).map((m) => (
            <button key={m} onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-full capitalize ${mode === m ? "bg-gradient-to-r from-[#d97757] to-[#b8453a] text-white font-semibold" : "text-[var(--muted)]"}`}>
              {m}
            </button>
          ))}
        </div>
        {(["claude", "codex", "gemini"] as AgentId[]).map((a) => (
          <select key={a} value={(models as any)[a] ?? MODELS[a][0]}
            onChange={(e) => setModels({ ...models, [a]: e.target.value })}
            className="bg-[var(--panel)] border border-[var(--panel-border)] rounded px-1.5 py-1 text-[11px]">
            {MODELS[a].map((m) => <option key={m} value={m}>{a}: {m}</option>)}
          </select>
        ))}
        <select value={models.synthesizer}
          onChange={(e) => setModels({ ...models, synthesizer: e.target.value as AgentId })}
          className="bg-[var(--panel)] border border-[var(--panel-border)] rounded px-1.5 py-1 text-[11px]">
          {(["claude", "codex", "gemini"] as AgentId[]).map((a) => <option key={a} value={a}>merge: {a}</option>)}
        </select>
        <span className="text-[11px] text-[#f59e0b] w-28 text-right">
          {running ? `● Round ${round || 1} of 3` : "idle"}
        </span>
      </div>
    </header>
  );
}
```

- [ ] **Step 2: Implement PromptBar**

```tsx
// components/PromptBar.tsx
"use client";
import { useState } from "react";

export function PromptBar({ onSubmit, running }: { onSubmit: (q: string) => void; running: boolean }) {
  const [q, setQ] = useState("");
  return (
    <div className="px-4 py-3">
      <div className="flex gap-2 items-center bg-[var(--panel)] border border-[var(--panel-border)] rounded-3xl pl-4 pr-2 py-2">
        <input value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && q.trim() && !running) onSubmit(q.trim()); }}
          placeholder="Ask the tribunal anything…"
          className="flex-1 bg-transparent outline-none text-sm text-[var(--text)] placeholder:text-[var(--muted)]" />
        <button disabled={!q.trim() || running} onClick={() => onSubmit(q.trim())}
          className="bg-gradient-to-r from-[#d97757] to-[#4285f4] text-white text-xs font-bold px-4 py-2 rounded-2xl disabled:opacity-40">
          {running ? "Debating…" : "Debate ⏎"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Implement QuotaBanner**

```tsx
// components/QuotaBanner.tsx
"use client";
import { useState } from "react";

export function QuotaBanner() {
  const [show, setShow] = useState(true);
  if (!show) return null;
  return (
    <div className="bg-[#1b1726] border-b border-[var(--panel-border)] text-[11px] text-[var(--muted)] px-4 py-1.5 flex justify-between">
      <span>⚠ Each debate runs the Claude / Codex / Gemini CLIs on your subscription quotas — Claude is called ~4× and draws on your 5-hour window.</span>
      <button onClick={() => setShow(false)} className="text-[var(--text)]">dismiss ✕</button>
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add components/Header.tsx components/PromptBar.tsx components/QuotaBanner.tsx
git commit -m "feat: Header, PromptBar, QuotaBanner"
```

---

### Task 15: Main page wiring

**Files:**
- Modify: `app/page.tsx`, `app/layout.tsx`

- [ ] **Step 1: Implement `app/page.tsx`**

```tsx
// app/page.tsx
"use client";
import { useReducer, useState, useRef } from "react";
import { Header } from "@/components/Header";
import { PromptBar } from "@/components/PromptBar";
import { QuotaBanner } from "@/components/QuotaBanner";
import { AgentColumn } from "@/components/AgentColumn";
import { VerdictDock } from "@/components/VerdictDock";
import { debateReducer, initialDebateState, streamDebate } from "@/lib/sseClient";
import { AgentId, Mode, ModelSelection, ALL_AGENTS } from "@/lib/types";

export default function Page() {
  const [state, dispatch] = useReducer(debateReducer, undefined, initialDebateState);
  const [mode, setMode] = useState<Mode>("research");
  const [models, setModels] = useState<ModelSelection>({ synthesizer: "claude" });
  const [running, setRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  async function start(prompt: string) {
    dispatch({ type: "done", record: undefined as any }); // reset visual flags
    Object.assign(state, initialDebateState()); // fresh state for new run
    setRunning(true);
    abortRef.current = new AbortController();
    try {
      await streamDebate({ prompt, mode, models }, (e) => dispatch(e), abortRef.current.signal);
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col">
      <Header mode={mode} setMode={setMode} models={models} setModels={setModels} round={state.round} running={running} />
      <QuotaBanner />
      <PromptBar onSubmit={start} running={running} />
      <div className="grid grid-cols-3 gap-2.5 px-4 pb-3 flex-1">
        {ALL_AGENTS.map((a: AgentId) => (
          <AgentColumn key={a} id={a} model={(models as any)[a]} status={state.status[a]}
            text={state.text[a]} activeRound={state.round} />
        ))}
      </div>
      <div className="px-4 pb-4">
        <VerdictDock verdict={state.verdict} round={state.round} running={running} />
      </div>
      {state.error && <p className="text-red-400 text-xs px-4 pb-4">Error: {state.error}</p>}
    </main>
  );
}
```

> Note: replace the `Object.assign`/reset hack with a proper `reset` action if the reducer needs it — add a `{ type: "reset" }` case returning `initialDebateState()` and dispatch that at the start of `start()`. Implement that cleanly:

- [ ] **Step 2: Add a reset action to the reducer**

In `lib/sseClient.ts`, extend the reducer's switch with:

```ts
    case "reset" as any: return initialDebateState();
```

and in `app/page.tsx` `start()`, replace the first two lines of the body with:

```ts
    dispatch({ type: "reset" } as any);
    setRunning(true);
```

- [ ] **Step 3: Ensure `app/layout.tsx` imports globals and sets metadata**

```tsx
// app/layout.tsx
import "./globals.css";
export const metadata = { title: "Tribunal — Agent Debate Portal" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
```

- [ ] **Step 4: Build to verify types**

Run: `npm run build`
Expected: compiles. Then `npm run dev` and open http://localhost:4242 — the full Arena UI renders (idle). Do NOT click Debate unless intending to spend quota.

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx app/layout.tsx lib/sseClient.ts
git commit -m "feat: wire main page (columns + verdict + streaming)"
```

---

### Task 16: History drawer

**Files:**
- Create: `app/api/debates/route.ts` (list), `app/api/debates/[id]/route.ts` (load), `components/HistoryDrawer.tsx`
- Modify: `app/page.tsx` (mount drawer + load handler)

- [ ] **Step 1: List + load API routes**

```ts
// app/api/debates/route.ts
import { listDebates } from "@/lib/storage";
export const runtime = "nodejs";
export async function GET() { return Response.json(listDebates()); }
```

```ts
// app/api/debates/[id]/route.ts
import { loadDebate } from "@/lib/storage";
export const runtime = "nodejs";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rec = loadDebate(id);
  return rec ? Response.json(rec) : new Response("not found", { status: 404 });
}
```

- [ ] **Step 2: HistoryDrawer component**

```tsx
// components/HistoryDrawer.tsx
"use client";
import { useEffect, useState } from "react";
import { DebateRecord } from "@/lib/types";

interface Summary { id: string; timestamp: string; prompt: string; mode: string; }

export function HistoryDrawer({ onLoad }: { onLoad: (r: DebateRecord) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Summary[]>([]);
  useEffect(() => { if (open) fetch("/api/debates").then((r) => r.json()).then(setItems); }, [open]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="fixed top-3 right-3 text-[11px] text-[var(--muted)] z-10">history ▾</button>
      {open && (
        <div className="fixed inset-0 bg-black/50 z-20" onClick={() => setOpen(false)}>
          <div className="absolute right-0 top-0 h-full w-80 bg-[var(--panel)] p-4 overflow-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold mb-3">Past debates</h3>
            {items.length === 0 && <p className="text-[var(--muted)] text-sm">none yet</p>}
            {items.map((it) => (
              <button key={it.id} onClick={() => fetch(`/api/debates/${it.id}`).then((r) => r.json()).then((rec) => { onLoad(rec); setOpen(false); })}
                className="block w-full text-left border-b border-[var(--panel-border)] py-2 text-sm hover:opacity-80">
                <div className="truncate">{it.prompt}</div>
                <div className="text-[10px] text-[var(--muted)]">{it.mode} · {new Date(it.timestamp).toLocaleString()}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
```

- [ ] **Step 3: Mount in `app/page.tsx`**

Add a `loadRecord` action to the reducer that hydrates state from a saved `DebateRecord`:

```ts
// lib/sseClient.ts — add to reducer switch
    case "load" as any: {
      const r = (e as any).record as import("./types").DebateRecord;
      const text = initialDebateState().text;
      (["claude","codex","gemini"] as const).forEach((a) => {
        text[a] = { 1: r.rounds.r1[a] ?? "", 2: r.rounds.r2[a] ?? "", 3: r.rounds.r3[a] ?? "" };
      });
      return { ...initialDebateState(), text, verdict: r.verdict, round: 3 };
    }
```

In `app/page.tsx`, import `HistoryDrawer` and render `<HistoryDrawer onLoad={(rec) => dispatch({ type: "load", record: rec } as any)} />` inside `<main>`.

- [ ] **Step 4: Build + commit**

Run: `npm run build` (expected: compiles).

```bash
git add app/api/debates components/HistoryDrawer.tsx app/page.tsx lib/sseClient.ts
git commit -m "feat: debate history drawer (list + reopen)"
```

---

## Phase 7 — Docs & final checks

### Task 17: README with the deferred live smoke steps

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write the README**

````markdown
# Tribunal — Agent Debate Portal

Local dashboard where Claude, Codex, and Gemini debate a prompt and return a unified verdict.
Runs the three native CLIs on your existing subscriptions (no API keys).

## Prerequisites
- `claude`, `codex`, `gemini` CLIs installed and logged in.
- Node 20+.

## Run
```bash
npm install
npm run dev        # http://localhost:4242
```

## Test (no quota cost — CLIs are mocked)
```bash
npm test
```

## Live smoke test (spends quota — Claude ~4×, draws your 5-hour window)
1. `npm run dev`, open http://localhost:4242.
2. Pick **Research**, type: *"Is SQLite a good fit for a single-user desktop app?"*
3. Click **Debate**. Watch R1→R2→R3 fill the three columns, then the Verdict populate.
4. Confirm the saved JSON appears in `debates/`.
5. If a column shows "unavailable", check that CLI's login (`claude`, `codex login status`, `gemini`).

## Config
- `DEBATE_TIMEOUT_MS` in `.env.local` (default 180000 = 3 min).
- Per-agent models + synthesizer chosen in the header dropdowns.
````

- [ ] **Step 2: Run the full test suite**

Run: `npm test`
Expected: all suites PASS (prompts, parse, run, orchestrator, verdict, storage, sse-reducer).

- [ ] **Step 3: Final build**

Run: `npm run build`
Expected: clean build.

- [ ] **Step 4: Commit**

```bash
git add README.md && git commit -m "docs: README with deferred live-smoke steps"
```

---

## Self-Review (completed during planning)

- **Spec coverage:** engine/CLIs (Tasks 3–10), R1→R2→R3→merge flow + option B (Task 7, 10), verdict JSON contract (Tasks 1, 8), resilience/timeout/drop-out/abort (Tasks 5, 7), Arena UI + bottom dock (Tasks 12–15), per-agent + synthesizer model pickers (Task 14), persistence + history (Tasks 9, 16), quota warning (Task 14), port 4242 (Task 0.1), deferred smoke (Task 4 note, Task 17). All spec sections map to tasks.
- **Placeholders:** none — every code step has real code. The one "reset hack" in Task 15 Step 1 is immediately corrected in Step 2 with explicit code.
- **Type consistency:** `StreamEvent`, `AgentId`, `RoundId`, `Verdict`, `DebateRecord`, `ModelSelection` defined once in Task 1 and used consistently. `runCli`/`RunOptions`/`AgentAdapter` names align across Tasks 3, 5, 6. `debateReducer`/`initialDebateState`/`streamDebate` align across Tasks 11, 15, 16.

## Notes / open items deferred to build time
- Exact stream-json field paths per installed CLI version — reconciled in Task 4 against captured fixtures.
- Codex `exec` streaming granularity — adapter treats stdout as line-delta text; refine `CODEX_NOISE` against the real fixture.
