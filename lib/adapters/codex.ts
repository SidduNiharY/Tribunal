// lib/adapters/codex.ts
import { AgentAdapter, RunOptions } from "./types";
import { lineSplitter, cleanCodex } from "./parse";
import { runCli } from "./run";

export const codexAdapter: AgentAdapter = {
  id: "codex",
  command: "codex",
  buildArgs(prompt, model) {
    const args = ["exec"];
    if (model) args.push("-c", `model=${model}`);
    args.push(prompt);
    return args;
  },
  createParser() {
    const split = lineSplitter();
    return (chunk: string) =>
      split(chunk)
        .map(cleanCodex)
        .filter(Boolean)
        .map((l) => l + "\n");
  },
  run(opts: RunOptions) {
    return runCli({
      command: this.command,
      args: this.buildArgs(opts.prompt, opts.model),
      timeoutMs: opts.timeoutMs,
      createParser: this.createParser,
      onDelta: opts.onDelta,
      spawnFn: opts.spawnFn,
    });
  },
};
