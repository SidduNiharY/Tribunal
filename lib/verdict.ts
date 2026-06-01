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
    } catch {
      /* fall through */
    }
  }
  return { ...EMPTY, bottomLine: raw.trim().slice(0, 2000) };
}
