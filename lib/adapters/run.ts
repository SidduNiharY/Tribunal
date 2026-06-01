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
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 || code === null) resolve(full);
      else reject(new Error(`${opts.command} exited with code ${code}`));
    });
  });
}
