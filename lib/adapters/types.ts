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
