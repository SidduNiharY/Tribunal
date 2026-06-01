// lib/adapters/gemini.ts
import { AgentAdapter, RunOptions } from "./types";
import { lineSplitter, extractGemini } from "./parse";
import { runCli } from "./run";

export const geminiAdapter: AgentAdapter = {
  id: "gemini",
  command: "gemini",
  buildArgs(prompt, model) {
    const args = ["-p", prompt, "-o", "stream-json"];
    if (model) args.push("-m", model);
    return args;
  },
  createParser() {
    const split = lineSplitter();
    return (chunk: string) => split(chunk).map(extractGemini).filter(Boolean);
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
