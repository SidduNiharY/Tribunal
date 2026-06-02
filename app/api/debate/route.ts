// app/api/debate/route.ts
import { NextRequest } from "next/server";
import { runDebate } from "@/lib/orchestrator";
import { realRunAgent, realMerge, saveDebate } from "@/lib/realAgents";
import { StreamEvent, Mode, ModelSelection } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const prompt: string = body.prompt ?? "";
  const mode: Mode = body.mode === "create" ? "create" : "research";
  const models: ModelSelection = { synthesizer: "claude", ...(body.models ?? {}) };
  const timeoutMs = Number(process.env.DEBATE_TIMEOUT_MS ?? 600000);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: StreamEvent) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
      try {
        const record = await runDebate({
          prompt,
          mode,
          models,
          timeoutMs,
          runAgent: realRunAgent,
          mergeFn: realMerge,
          emit: send,
        });
        try {
          saveDebate(record);
        } catch {
          /* non-fatal */
        }
      } catch (err: any) {
        send({ type: "error", message: err?.message ?? "debate failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
