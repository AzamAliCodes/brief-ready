"use client";

import { Check, CheckSquare, Pencil, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CATEGORY_LABELS } from "@/lib/categories";
import { deriveChecklist } from "@/lib/derive";
import { formatChecklist } from "@/lib/export";
import type { ProjectType } from "@/lib/schema";
import { CopyButton } from "./CopyButton";

interface ChecklistProps {
  project: ProjectType;
  onSaveOverride: (pointId: string, text: string) => void;
  onClearOverride: (pointId: string) => void;
  onSelectPoint: (pointId: string) => void;
  onCopyAnnounce: (msg: string) => void;
}

export function Checklist({
  project,
  onSaveOverride,
  onClearOverride,
  onSelectPoint,
  onCopyAnnounce,
}: ChecklistProps) {
  const items = useMemo(() => deriveChecklist(project), [project]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());

  function toggleChecked(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-muted">
          Confirmed deliverables and features only.
        </p>
        <CopyButton
          label="Copy"
          getText={() => formatChecklist(project, "markdown")}
          onCopyAnnounce={onCopyAnnounce}
        />
      </div>

      {items.length === 0 ? (
        <div className="glass-subtle rounded-3xl border border-dashed border-line-strong p-8 text-center">
          <CheckSquare
            className="mx-auto mb-2 h-5 w-5 text-ink-muted/60"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-ink">
            No confirmed deliverables yet
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Mark a deliverable or feature as Confirmed, or merge a client reply.
          </p>
        </div>
      ) : (
        <ul className="glass-panel divide-y divide-white/10 overflow-hidden rounded-3xl">
          {items.map((item) => {
            const isEditing = editingId === item.pointId;
            const isChecked = checkedIds.has(item.pointId);

            return (
              <li
                key={item.pointId}
                className="group px-4 py-3.5 transition hover:bg-white/[0.06]"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="glass-input w-full rounded-xl px-2.5 py-1.5 text-sm text-ink focus:border-accent focus:outline-2 focus:outline-accent/30"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-ink"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveOverride(item.pointId, draft);
                          setEditingId(null);
                        }}
                        className="glass-btn-accent inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleChecked(item.pointId)}
                        className="mt-1 h-4 w-4 rounded border-line-strong accent-stone-200 focus:ring-stone-200"
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm ${
                            isChecked ? "text-ink-muted line-through" : "text-ink"
                          }`}
                        >
                          {item.text}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-muted">
                          <span>{CATEGORY_LABELS[item.category]}</span>
                          {item.isOverridden && (
                            <span className="text-zinc-300">Edited</span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              onSelectPoint(item.pointId);
                            }}
                            className="text-accent underline underline-offset-2 hover:text-accent-hover"
                          >
                            Source
                          </button>
                        </span>
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      {item.isOverridden && (
                        <button
                          type="button"
                          onClick={() => onClearOverride(item.pointId)}
                          aria-label={`Reset checklist item: ${item.text}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-white/12 hover:text-ink sm:h-7 sm:w-7"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.pointId);
                          setDraft(item.text);
                        }}
                        aria-label={`Edit checklist item: ${item.text}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-white/12 hover:text-ink sm:h-7 sm:w-7"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
