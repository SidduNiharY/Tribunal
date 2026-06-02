// app/page.tsx
"use client";
import { useReducer, useState, useRef } from "react";
import { Header } from "@/components/Header";
import { PromptBar } from "@/components/PromptBar";
import { QuotaBanner } from "@/components/QuotaBanner";
import { AgentColumn } from "@/components/AgentColumn";
import { VerdictDock } from "@/components/VerdictDock";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { debateReducer, initialDebateState, streamDebate } from "@/lib/sseClient";
import { AgentId, Mode, ModelSelection, ALL_AGENTS } from "@/lib/types";

export default function Page() {
  const [state, dispatch] = useReducer(debateReducer, undefined, initialDebateState);
  const [mode, setMode] = useState<Mode>("research");
  const [models, setModels] = useState<ModelSelection>({ synthesizer: "claude" });
  const [running, setRunning] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  async function start(prompt: string) {
    dispatch({ type: "reset" });
    setRunning(true);
    abortRef.current = new AbortController();
    try {
      await streamDebate({ prompt, mode, models }, (e) => dispatch(e), abortRef.current.signal);
    } catch (err) {
      dispatch({ type: "error", message: err instanceof Error ? err.message : "stream failed" });
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="h-screen overflow-hidden flex flex-col">
      <Header
        mode={mode}
        setMode={setMode}
        models={models}
        setModels={setModels}
        round={state.round}
        running={running}
        onOpenHistory={() => setHistOpen(true)}
      />
      <QuotaBanner />
      <PromptBar onSubmit={start} running={running} />
      <div className="grid grid-cols-3 gap-2.5 px-4 pb-3 flex-1 min-h-0">
        {ALL_AGENTS.map((a: AgentId) => (
          <AgentColumn
            key={a}
            id={a}
            model={models[a]}
            status={state.status[a]}
            text={state.text[a]}
            activeRound={state.round}
          />
        ))}
      </div>
      <div className="px-4 pb-4">
        <VerdictDock verdict={state.verdict} round={state.round} running={running} />
      </div>
      {state.error && <p className="text-red-400 text-xs px-4 pb-4">Error: {state.error}</p>}
      <HistoryDrawer
        open={histOpen}
        onClose={() => setHistOpen(false)}
        onLoad={(rec) => dispatch({ type: "load", record: rec })}
      />
    </main>
  );
}
