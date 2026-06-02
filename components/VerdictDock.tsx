// components/VerdictDock.tsx
"use client";
import { useState } from "react";
import { Verdict, RoundId } from "@/lib/types";
import { Markdown } from "./Markdown";

export function VerdictDock({
  verdict,
  round,
  running,
}: {
  verdict: Verdict | null;
  round: RoundId | 0;
  running: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="verdict-border">
      <div className="bg-[#120f1c] rounded-[11px] p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-white text-xs font-extrabold tracking-wide">⚖ THE VERDICT</span>
          <span className="text-[var(--muted)] text-[10px]">
            {verdict
              ? "final"
              : running
              ? `forming — round ${round || 1} of 3…`
              : "run a debate to see the verdict"}
          </span>
        </div>
        {!verdict ? (
          <div className="h-2 rounded bg-[#241d36] overflow-hidden">
            <div
              className="h-full grad-progress transition-all"
              style={{ width: `${(Number(round) / 3) * 100}%` }}
            />
          </div>
        ) : (
          <>
            <div className="flex gap-2 flex-wrap items-center">
              <span className="text-[#0a0e16] bg-[#34d399] rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                ✓ Agreements {verdict.agreements.length}
              </span>
              <span className="text-[#0a0e16] bg-[#f59e0b] rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                ✗ Disagreements {verdict.disagreements.length}
              </span>
              <button
                onClick={() => setOpen((v) => !v)}
                className="text-[var(--text)] border border-[var(--panel-border)] rounded-full px-2.5 py-0.5 text-[11px]"
              >
                {open ? "Hide" : "View full verdict →"}
              </button>
            </div>
            {open && (
              <div className="mt-3 space-y-4 text-sm max-h-[40vh] overflow-auto">
                <section>
                  <h4 className="text-[#34d399] font-bold mb-1">Agreements</h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {verdict.agreements.map((a, i) => (
                      <li key={i}>
                        <b>{a.point}.</b> {a.detail}
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h4 className="text-[#f59e0b] font-bold mb-1">Disagreements</h4>
                  {verdict.disagreements.map((d, i) => (
                    <div key={i} className="mb-2">
                      <div className="font-semibold">{d.topic}</div>
                      <ul className="pl-3">
                        {Object.entries(d.positions).map(([ag, pos]) => (
                          <li key={ag}>
                            <span className="uppercase text-xs text-[var(--muted)]">{ag}</span>: {pos}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
                <section>
                  <h4 className="text-white font-bold mb-1">Bottom line</h4>
                  <Markdown>{verdict.bottomLine}</Markdown>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
