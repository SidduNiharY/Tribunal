# Tribunal — Agent Debate Portal

Local dashboard where **Claude, Codex, and Gemini** debate a prompt and return a unified verdict
showing what they **agree** on, where they **disagree**, and **why**. Runs the three native CLIs on
your existing subscriptions — **no API keys**.

## How a debate works

```
R1 independent   → each agent answers the prompt alone (parallel)
R2 rebuttal      → each agent sees the others, says where it agrees/disagrees & why, revises
R3 verdict draft → each agent proposes its own agreements/disagreements report
MERGE            → one model (default Claude, switchable) merges the drafts into ONE verdict
```

## Prerequisites

- `claude`, `codex`, `gemini` CLIs installed and **logged in**.
- Node 20+.

## Run

```bash
npm install
npm run dev        # http://localhost:4242
```

## Test (no quota cost — the CLIs are mocked)

```bash
npm test
```

## Live smoke test (spends quota — Claude is called ~4×, drawing on your 5-hour window)

1. `npm run dev`, open http://localhost:4242.
2. Pick **Research**, type: *"Is SQLite a good fit for a single-user desktop app?"*
3. Click **Debate**. Watch R1 → R2 → R3 fill the three columns, then the Verdict populate in the dock.
4. Confirm a JSON file appears in `debates/`, and that **history ▾** can reopen it.
5. If a column shows "unavailable", re-check that CLI's login (`claude`, `codex login status`, `gemini`).
   The debate continues with the remaining agents as long as at least two succeed.

> **First live run:** the stream-json output shapes can vary by CLI version. If a column streams nothing
> but still completes, capture one sample (see `docs/superpowers/plans/...` Task 4) and adjust the field
> paths in `lib/adapters/parse.ts` (`extractClaude` / `extractGemini` / `cleanCodex`).

## Config

- `DEBATE_TIMEOUT_MS` in `.env.local` (default `180000` = 3 min per CLI call).
- Per-agent models + the synthesizer are chosen in the header dropdowns.

## Architecture

| Layer | Files |
|---|---|
| CLI adapters (spawn + parse) | `lib/adapters/{claude,codex,gemini,parse,run}.ts` |
| Orchestrator (R1→R2→R3→merge) | `lib/orchestrator.ts` |
| Verdict parsing / storage | `lib/verdict.ts`, `lib/storage.ts` |
| SSE route + real wiring | `app/api/debate/route.ts`, `lib/realAgents.ts` |
| Arena UI | `app/page.tsx`, `components/*` |

Design spec and implementation plan live in `docs/superpowers/`.
