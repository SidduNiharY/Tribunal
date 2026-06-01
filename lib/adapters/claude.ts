// lib/adapters/claude.ts
import { AgentAdapter, RunOptions } from "./types";
import { lineSplitter, extractClaude } from "./parse";
import { runCli } from "./run";

export const claudeAdapter: AgentAdapter = {
  id: "claude",
  command: "claude",
  buildArgs(prompt, model) {
    const args = [
      "-p",
      prompt,
      "--output-format",
      "stream-json",
      "--include-partial-messages",
      "--verbose",
    ];
    if (model) args.push("--model", model);
    return args;
  },
  createParser() {
    const split = lineSplitter();
    return (chunk: string) => split(chunk).map(extractClaude).filter(Boolean);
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
