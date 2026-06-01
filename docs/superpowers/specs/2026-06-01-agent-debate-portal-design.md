# Agent Debate Portal — Design Spec

**Working name:** Tribunal
**Date:** 2026-06-01
**Status:** Approved design, pre-implementation
**Project root:** `~/Desktop/agent-debate-portal` (standalone — unrelated to the Dev Company factory)

---

## 1. Purpose

A local web dashboard where three AI agents — **Claude**, **Codex** (OpenAI), and **Gemini** — independently tackle a prompt, rebut each other, and collaboratively produce a single **Verdict** that reports what all three **agree** on, where they **disagree**, and **why**.

Two modes:
- **Research** — investigate a topic; Verdict reads as *findings*.
- **Create** — design/build something; Verdict reads as *the chosen design + alternatives considered*.

The mode changes only the prompt framing, not the flow.

---

## 2. Engine: native CLIs (no API keys)

The orchestrator spawns the three CLIs already installed and logged in on this machine, as subprocesses. Each runs on **its own subscription quota** — no API keys, no per-token billing.

| Agent | Command (headless) | Quota consumed |
|---|---|---|
| Claude | `claude -p "<prompt>" --output-format stream-json --model <opus\|sonnet>` | Claude Max 5-hour window |
| Codex | `codex exec "<prompt>" -c model=<model>` | ChatGPT/Codex quota |
| Gemini | `gemini -p "<prompt>" -o stream-json -m <model>` | Gemini quota/free tier |

**Quota warning (documented, surfaced in UI):** Claude is invoked in R1, R2, the verdict draft, and (by default) the merge → up to **~4 Claude calls per debate**, the heaviest draw on the 5-hour window that also powers the user's Claude Code sessions. Codex and Gemini get ~3 calls each. A full debate is ~10 CLI invocations.

**Why not OpenCode or a unified gateway:** OpenCode has 0 credentials configured and routing subscription quotas through it is unreliable. The native CLIs are already authenticated against exactly the quotas we want. A gateway would add a setup burden and a failure point for no benefit.

**Adapter isolation:** one small module per CLI (`claudeAdapter`, `codexAdapter`, `geminiAdapter`), each responsible for: building the argv, spawning, parsing that CLI's output format, and emitting normalized stream events `{ agent, round, deltaText }`. If one CLI changes its output format, only its adapter changes.

---

## 3. Debate flow

```
User: prompt + mode (Research|Create) + per-agent model picks + synthesizer pick  →  Debate

ROUND 1 · independent          (3 CLIs spawn in parallel)
   each agent answers the prompt alone → streams into its column

ROUND 2 · rebuttal             (3 CLIs spawn in parallel)
   each agent is fed the other two R1 answers →
   "Where do you agree? Where do you disagree, and WHY? Revise if warranted."
   → streams into its column under Round 2

ROUND 3 · verdict draft        (3 CLIs spawn in parallel)
   each agent is fed all R1+R2 content → proposes its own Agreements/Disagreements report

MERGE · the Verdict            (1 call, default Claude, switchable)
   fed all three R3 drafts → emits the single final Verdict as structured JSON
   → bottom dock renders it
```

This is option **B** from brainstorming: all three models genuinely shape the verdict, but the user still gets one unified report.

### Verdict JSON contract

The merge step must emit exactly this shape (the UI depends on it):

```json
{
  "agreements": [
    { "point": "short claim", "detail": "one or two sentences" }
  ],
  "disagreements": [
    {
      "topic": "what they split on",
      "positions": {
        "claude": "Claude's stance + reasoning",
        "codex":  "Codex's stance + reasoning",
        "gemini": "Gemini's stance + reasoning"
      }
    }
  ],
  "bottomLine": "synthesized recommendation / answer"
}
```

If an agent dropped out, its key is omitted from `positions` and the merge prompt is told which agents are present.

---

## 4. Resilience

- **Per-call timeout: 180s** (3 min), configurable via `.env`.
- An agent call **fails** on non-zero exit, timeout, or empty output.
- On failure, the agent's column shows a red **"unavailable"** state; the debate **continues with the remaining agents**.
  - R2 only rebuts against agents that survived R1.
  - R3 only runs for surviving agents.
  - Merge runs on whatever drafts exist.
- **Abort condition:** if fewer than **2** agents survive a round, stop and show a clear error (a debate needs at least two voices).
- Failures are surfaced **inline in the column**, never as a global crash.

---

## 5. UI

**Visual direction: "Arena"** — bold, energetic, dark canvas, strong per-agent brand colors, gradients, a debate-stage feel with the current speaker subtly elevated/glowing.

**Agent colors:** Claude `#d97757` (coral), Codex `#10a37f` (green), Gemini `#4285f4 → #9b72cb` (blue→violet gradient).

**Layout (approved):**
- **Header** — gradient ⚔ TRIBUNAL wordmark, Research/Create toggle, live round indicator.
- **Prompt pill** — rounded input + glowing Debate button.
- **Three agent columns** — each: gradient header with agent name + model chip; body shows Round 1 (collapsible) and Round 2 (rebuttal); live token streaming; per-column status (idle / thinking / typing / done / unavailable).
- **The Verdict — bottom dock** — full-width strip with a gradient border. While the debate runs it shows a **pending/progress state** ("Verdict forming — Round 2 of 3…"); once the merge completes it **populates** with Agreements / Disagreements chips (with counts) and expands to the full structured report on click. Gives columns max width.

**Streaming:** Server-Sent Events from `/api/debate` push normalized `{ agent, round, deltaText, status }` events; the client appends them to the right column in real time.

---

## 6. Model selection

Per-agent dropdowns in the header, limited to CLI-supported models:
- Claude: `opus` (default) / `sonnet`
- Codex: model via `-c model=<id>` (default = logged-in default)
- Gemini: `-m <id>` (e.g. `2.5-pro` default / `2.5-flash`)
- **Synthesizer/merger**: its own dropdown, **default Claude**, switchable to Codex or Gemini to spare the Claude window.

---

## 7. Persistence

- **No database.** Each completed debate is saved as JSON to `~/Desktop/agent-debate-portal/debates/{timestamp}.json` (prompt, mode, model picks, all round outputs, final Verdict).
- A **Save** action writes the file; a **History** list reads the `debates/` folder so past debates can be reopened and re-read (read-only replay).
- `debates/` is git-ignored.

---

## 8. Stack & non-goals

**Stack:**
- Next.js 15 (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- `child_process.spawn` for CLI invocation (no AI SDKs, no API keys)
- SSE for streaming
- Local-only dev server on **port 4242** (configurable in `.env`)

**Non-goals (v1):**
- No authentication (single local user).
- No deployment / hosting.
- No database.
- No multi-user or sharing.
- No more than one rebuttal round (R2). Convergence loops are out of scope.

---

## 9. Component boundaries

| Unit | Responsibility | Depends on |
|---|---|---|
| `app/page.tsx` | Main screen: prompt, mode toggle, model pickers, columns, verdict dock | UI components, SSE client |
| `app/api/debate/route.ts` | Orchestrator: runs R1→R2→R3→merge, emits SSE | orchestrator lib, adapters |
| `lib/orchestrator.ts` | Round sequencing, parallelism, failure handling, merge invocation | adapters |
| `lib/adapters/{claude,codex,gemini}.ts` | Spawn one CLI, parse its output, emit normalized events | `child_process` |
| `lib/prompts.ts` | Mode-aware prompt templates for R1/R2/R3/merge | — |
| `lib/verdict.ts` | Validate/parse the merge output into the Verdict JSON contract | — |
| `lib/storage.ts` | Save/list/load debates in `debates/` | fs |
| `components/AgentColumn.tsx` | One agent column: rounds, streaming text, status | — |
| `components/VerdictDock.tsx` | Bottom dock: chips, expandable full report | — |

Each unit is independently testable; adapters and orchestrator can be unit-tested without the UI.

---

## 10. Testing approach

- **Adapter tests** — feed recorded CLI output samples, assert normalized events. (No live CLI calls in unit tests.)
- **Orchestrator tests** — mock adapters; assert round sequencing, parallelism, failure handling (agent drops → continue; <2 → abort), and merge invocation.
- **Verdict parsing tests** — malformed/partial merge output → graceful handling.
- **One manual smoke** — a real end-to-end debate against the live CLIs (documented steps), since live runs consume quota.

---

## 11. Open items for the implementation plan

- Exact stream-json event schema per CLI (confirm against installed versions during build).
- Codex `exec` streaming granularity (line-buffered vs chunked) — adapter normalizes regardless.
- Whether R1 is collapsible by default or expanded.
