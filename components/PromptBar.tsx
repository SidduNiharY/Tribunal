// components/PromptBar.tsx
"use client";
import { useState } from "react";

export function PromptBar({
  onSubmit,
  running,
}: {
  onSubmit: (q: string) => void;
  running: boolean;
}) {
  const [q, setQ] = useState("");
  return (
    <div className="px-4 py-3">
      <div className="flex gap-2 items-center bg-[var(--panel)] border border-[var(--panel-border)] rounded-3xl pl-4 pr-2 py-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && q.trim() && !running) onSubmit(q.trim());
          }}
          placeholder="Ask the tribunal anything…"
          className="flex-1 bg-transparent outline-none text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
        />
        <button
          disabled={!q.trim() || running}
          onClick={() => onSubmit(q.trim())}
          className="grad-debate text-white text-xs font-bold px-4 py-2 rounded-2xl disabled:opacity-40"
        >
          {running ? "Debating…" : "Debate ⏎"}
        </button>
      </div>
    </div>
  );
}
