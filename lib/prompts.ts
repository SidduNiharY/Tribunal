// lib/prompts.ts
import { AgentId, Mode } from "./types";

const NAME: Record<AgentId, string> = { claude: "Claude", codex: "Codex", gemini: "Gemini" };

function others(map: Partial<Record<AgentId, string>>): string {
  return Object.entries(map)
    .map(([id, ans]) => `### ${NAME[id as AgentId]}'s answer\n${ans}`)
    .join("\n\n");
}

export function round1Prompt(question: string, mode: Mode): string {
  if (mode === "create") {
    return `You are one of three expert AI agents asked to CREATE something.
Task: ${question}

Propose a concrete solution/design. Give your proposal and the rationale behind each key choice. Be specific and decisive.`;
  }
  return `You are one of three expert AI agents asked to RESEARCH a question.
Question: ${question}

Investigate and answer thoroughly. Give your reasoning, the evidence behind it, and a clear conclusion.`;
}

export function round2Prompt(
  question: string,
  mode: Mode,
  otherAnswers: Partial<Record<AgentId, string>>
): string {
  return `The shared task was:
${question}

Two other expert agents answered. Review their answers:

${others(otherAnswers)}

Now: state clearly where you AGREE with them, where you DISAGREE and exactly WHY, and revise your own position if their points warrant it. Be specific about reasoning.`;
}

export function round3Prompt(
  question: string,
  allAnswers: Partial<Record<AgentId, string>>
): string {
  return `The shared task was:
${question}

Here is the full debate so far (initial answers and rebuttals):

${others(allAnswers)}

Produce YOUR assessment of the group's conclusion: list the points the group AGREES on, the points where they still DISAGREE (and why each side holds its position), and a single bottom-line recommendation.`;
}

export function mergePrompt(
  question: string,
  presentAgents: AgentId[],
  drafts: Partial<Record<AgentId, string>>
): string {
  const names = presentAgents.join(", ");
  return `You are the neutral synthesizer. The task was:
${question}

The following agents participated: ${names}. Each produced a verdict draft:

${others(drafts)}

Merge these into ONE final verdict. Respond with ONLY valid JSON (no prose, no code fences) in exactly this shape:
{
  "agreements": [{ "point": "string", "detail": "string" }],
  "disagreements": [{ "topic": "string", "positions": { ${presentAgents
    .map((a) => `"${a}": "string"`)
    .join(", ")} } }],
  "bottomLine": "string"
}
Only include keys in "positions" for agents that participated (${names}).`;
}
