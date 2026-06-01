// components/HistoryDrawer.tsx
"use client";
import { useEffect, useState } from "react";
import { DebateRecord } from "@/lib/types";

interface Summary {
  id: string;
  timestamp: string;
  prompt: string;
  mode: string;
}

export function HistoryDrawer({
  open,
  onClose,
  onLoad,
}: {
  open: boolean;
  onClose: () => void;
  onLoad: (r: DebateRecord) => void;
}) {
  const [items, setItems] = useState<Summary[]>([]);
  useEffect(() => {
    if (open)
      fetch("/api/debates")
        .then((r) => r.json())
        .then(setItems)
        .catch(() => setItems([]));
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/50 z-30" onClick={onClose}>
      <div
        className="absolute right-0 top-0 h-full w-80 bg-[var(--panel)] p-4 overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-bold">Past debates</h3>
          <button onClick={onClose} className="text-[var(--muted)] text-sm">
            ✕
          </button>
        </div>
        {items.length === 0 && <p className="text-[var(--muted)] text-sm">none yet</p>}
        {items.map((it) => (
          <button
            key={it.id}
            onClick={() =>
              fetch(`/api/debates/${it.id}`)
                .then((r) => r.json())
                .then((rec) => {
                  onLoad(rec);
                  onClose();
                })
            }
            className="block w-full text-left border-b border-[var(--panel-border)] py-2 text-sm hover:opacity-80"
          >
            <div className="truncate">{it.prompt}</div>
            <div className="text-[10px] text-[var(--muted)]">
              {it.mode} · {new Date(it.timestamp).toLocaleString()}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
