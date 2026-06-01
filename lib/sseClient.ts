// lib/sseClient.ts
import {
  AgentId,
  AgentStatus,
  RoundId,
  StreamEvent,
  Verdict,
  DebateRecord,
  ALL_AGENTS,
} from "./types";

export interface DebateState {
  round: RoundId | 0;
  status: Record<AgentId, AgentStatus>;
  text: Record<AgentId, Record<RoundId, string>>;
  verdict: Verdict | null;
  error: string | null;
  running: boolean;
}

export type DebateAction =
  | StreamEvent
  | { type: "reset" }
  | { type: "load"; record: DebateRecord };

export function initialDebateState(): DebateState {
  const status = Object.fromEntries(ALL_AGENTS.map((a) => [a, "idle"])) as Record<AgentId, AgentStatus>;
  const text = Object.fromEntries(
    ALL_AGENTS.map((a) => [a, { 1: "", 2: "", 3: "" }])
  ) as DebateState["text"];
  return { round: 0, status, text, verdict: null, error: null, running: false };
}

export function debateReducer(s: DebateState, e: DebateAction): DebateState {
  switch (e.type) {
    case "reset":
      return initialDebateState();
    case "load": {
      const r = e.record;
      const text = initialDebateState().text;
      ALL_AGENTS.forEach((a) => {
        text[a] = { 1: r.rounds.r1[a] ?? "", 2: r.rounds.r2[a] ?? "", 3: r.rounds.r3[a] ?? "" };
      });
      return { ...initialDebateState(), text, verdict: r.verdict, round: 3 };
    }
    case "round-start":
      return { ...s, round: e.round };
    case "status":
      return { ...s, status: { ...s.status, [e.agent]: e.status } };
    case "delta": {
      const agent = s.text[e.agent];
      return { ...s, text: { ...s.text, [e.agent]: { ...agent, [e.round]: agent[e.round] + e.text } } };
    }
    case "verdict":
      return { ...s, verdict: e.verdict };
    case "error":
      return { ...s, error: e.message };
    case "done":
      return { ...s, running: false };
    default:
      return s;
  }
}

/** Streams the POST SSE response, dispatching each event. */
export async function streamDebate(
  body: unknown,
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch("/api/debate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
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
