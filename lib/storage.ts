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

export interface DebateSummary {
  id: string;
  timestamp: string;
  prompt: string;
  mode: string;
}

export function listDebates(dir = DEFAULT_DIR): DebateSummary[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const r = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as DebateRecord;
      return { id: r.id, timestamp: r.timestamp, prompt: r.prompt, mode: r.mode };
    })
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function loadDebate(id: string, dir = DEFAULT_DIR): DebateRecord | null {
  if (!existsSync(dir)) return null;
  const match = readdirSync(dir).find((f) => f.includes(`_${id}.json`));
  if (!match) return null;
  return JSON.parse(readFileSync(path.join(dir, match), "utf8")) as DebateRecord;
}
