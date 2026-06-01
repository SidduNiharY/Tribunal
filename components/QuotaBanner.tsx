// components/QuotaBanner.tsx
"use client";
import { useState } from "react";

export function QuotaBanner() {
  const [show, setShow] = useState(true);
  if (!show) return null;
  return (
    <div className="bg-[#1b1726] border-b border-[var(--panel-border)] text-[11px] text-[var(--muted)] px-4 py-1.5 flex justify-between gap-3">
      <span>
        ⚠ Each debate runs the Claude / Codex / Gemini CLIs on your subscription quotas — Claude is
        called ~4× and draws on your 5-hour window.
      </span>
      <button onClick={() => setShow(false)} className="text-[var(--text)] shrink-0">
        dismiss ✕
      </button>
    </div>
  );
}
