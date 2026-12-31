"use client";

import { History, RotateCcw } from "lucide-react";
import { useState } from "react";
import { CATEGORY_LABELS } from "@/lib/categories";
import {
  diffSnapshots,
  type ProjectSnapshotType,
} from "@/lib/workspace";
import { StatusBadge } from "./StatusBadge";

interface ReplyHistoryProps {
  snapshots: ProjectSnapshotType[];
  onRestore: (snapshotId: string) => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function ReplyHistory({ snapshots, onRestore }: ReplyHistoryProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (snapshots.length < 2) return null;

  const latest = snapshots[snapshots.length - 1]!;
  const chosen =
    snapshots.find((s) => s.id === selectedId) ??
    snapshots[snapshots.length - 2]!;
  const diffs = diffSnapshots(chosen, latest);

  return (
    <section
      aria-label="Reply version history"
      className="glass-panel space-y-3 rounded-3xl p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            Version history ({snapshots.length})
          </h3>
        </div>
        {chosen.id !== latest.id && (
          <button
            type="button"
            onClick={() => onRestore(chosen.id)}
            className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-ink hover:bg-white/15"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Restore &ldquo;{chosen.label}&rdquo;</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {snapshots.map((snap, idx) => {
          const isCurrent = snap.id === latest.id;
          const isSelected = snap.id === chosen.id;
          return (
            <button
              key={snap.id}
              type="button"
              onClick={() => setSelectedId(snap.id)}
              className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                isSelected
                  ? "glass-btn-ink"
                  : "glass-pill text-ink-muted hover:text-ink"
              }`}
            >
              {idx === 0 ? "v1" : `v${idx + 1}`} · {snap.label}
              {isCurrent ? " (latest)" : ""}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-ink-muted">
        Comparing <strong className="text-ink">{chosen.label}</strong> (
        {formatTime(chosen.createdAt)}) →{" "}
        <strong className="text-ink">{latest.label}</strong>
      </p>

      {diffs.length === 0 ? (
        <p className="glass-subtle rounded-2xl px-3.5 py-3 text-xs text-ink-muted">
          No point changes between these two versions.
        </p>
      ) : (
        <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/12 bg-black/20">
          {diffs.map((item) => (
            <div key={`${item.kind}-${item.pointId}`} className="space-y-1.5 p-3">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-ink-muted">
                  {CATEGORY_LABELS[item.category]}
                </span>
                <span className="uppercase tracking-wider text-ink-muted/80">
                  {item.kind}
                </span>
              </div>
              {item.before && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-rose-200/90">
                  <StatusBadge status={item.before.status} compact />
                  <s>{item.before.statement}</s>
                </div>
              )}
              {item.after && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-200">
                  <StatusBadge status={item.after.status} compact />
                  <span>{item.after.statement}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
