// lib/adapters/run.ts
import { spawn as nodeSpawn } from "node:child_process";
import { SpawnLike } from "./types";

// Default spawn: stdin is ignored (immediate EOF). Some CLIs probe stdin —
// `codex exec` prints "Reading additional input from stdin..." and otherwise
// blocks forever on an open pipe — so we close it. claude -p and gemini -p take
// the prompt as an argument and don't read stdin, so this is safe for all three.
const defaultSpawn: SpawnLike = (command, args) =>
  nodeSpawn(command, args, { stdio: ["ignore", "pipe", "pipe"] }) as unknown as ReturnType<SpawnLike>;

export interface RunCliOptions {
  command: string;
  args: string[];
  timeoutMs: number;
  createParser: () => (chunk: string) => string[];
  onDelta: (text: string) => void;
  spawnFn?: SpawnLike;
}

export function runCli(opts: RunCliOptions): Promise<string> {
  const spawnFn: SpawnLike = opts.spawnFn ?? defaultSpawn;
  const parse = opts.createParser();
  let full = "";
  let stderr = "";
  const tail = () => (stderr.trim() ? `: ${stderr.trim().slice(-300)}` : "");
  return new Promise<string>((resolve, reject) => {
    const child = spawnFn(opts.command, opts.args);
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`${opts.command} timed out after ${opts.timeoutMs}ms${tail()}`));
    }, opts.timeoutMs);

    child.stdout.on("data", (chunk) => {
      for (const text of parse(chunk.toString())) {
        full += text;
        opts.onDelta(text);
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 || code === null) resolve(full);
      else reject(new Error(`${opts.command} exited with code ${code}${tail()}`));
    });
  });
}
