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
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

/** Claude `--output-format stream-json --include-partial-messages`. */
export function extractClaude(line: string): string {
  const o = tryParse(line);
  if (!o) return "";
  if (o.type === "stream_event" && o.event?.type === "content_block_delta") {
    return o.event.delta?.text ?? "";
  }
  if (o.type === "content_block_delta") return o.delta?.text ?? "";
  // With --include-partial-messages, Claude also emits a final consolidated
  // "assistant" message that repeats the streamed deltas. Ignore it — counting it
  // too would double the text and corrupt the JSON verdict produced at merge.
  return "";
}

/**
 * Gemini `-o stream-json` emits newline-delimited JSON. The assistant's text
 * arrives in incremental events: {type:"message", role:"assistant", content:"...", delta:true}.
 * Everything else — init, the echoed user message (role:"user"), and the result/stats
 * event — carries no assistant text and must be skipped.
 */
export function extractGemini(line: string): string {
  const o = tryParse(line);
  if (!o) return "";
  if (o.type === "message" && o.role === "assistant" && typeof o.content === "string") {
    return o.content;
  }
  return "";
}

const ANSI = /\x1b?\[[0-9;]*m/g;
const CODEX_NOISE = /^(\[\d{4}-|workdir:|model:|provider:|approval:|sandbox:|tokens used|thinking)/i;

/** Codex `exec` prints human-readable output; strip ANSI + known log lines. */
export function cleanCodex(line: string): string {
  const s = line.replace(ANSI, "").trim();
  if (!s) return "";
  if (CODEX_NOISE.test(s)) return "";
  return s;
}
