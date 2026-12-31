"use client";

import { AlertTriangle, Check, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type CategoryType,
} from "@/lib/categories";
import type { PointType, StatusType } from "@/lib/schema";
import { GlassSelect } from "./GlassSelect";

const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({
  value: c,
  label: CATEGORY_LABELS[c],
}));

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusType; label: string }> = [
  { value: "confirmed", label: "Confirmed" },
  { value: "unclear", label: "Needs clarification" },
  { value: "missing", label: "Missing" },
];

interface PointCardProps {
  point: PointType;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (
    patch: Partial<Pick<PointType, "category" | "status" | "statement">>
  ) => void;
  onDelete: () => void;
}

export function PointCard({
  point,
  isSelected,
  onSelect,
  onUpdate,
  onDelete,
}: PointCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [statement, setStatement] = useState(point.statement);
  const [category, setCategory] = useState<CategoryType>(point.category);
  const [status, setStatus] = useState<StatusType>(point.status);

  function startEdit() {
    setStatement(point.statement);
    setCategory(point.category);
    setStatus(point.status);
    setIsEditing(true);
  }

  function saveEdit() {
    const trimmed = statement.trim();
    if (!trimmed) return;
    onUpdate({ statement: trimmed, category, status });
    setIsEditing(false);
  }

  if (isEditing) {
    return (
      <article className="glass-panel rounded-2xl border-accent/60 p-3.5">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="block text-[11px] font-medium text-ink-muted">
            <span className="mb-1 block">Category</span>
            <GlassSelect
              value={category}
              onChange={setCategory}
              options={CATEGORY_OPTIONS}
              ariaLabel="Point category"
            />
          </div>
          <div className="block text-[11px] font-medium text-ink-muted">
            <span className="mb-1 block">Status</span>
            <GlassSelect
              value={status}
              onChange={setStatus}
              options={STATUS_OPTIONS}
              ariaLabel="Point status"
            />
          </div>
        </div>

        <label className="mt-2 block text-[11px] font-medium text-ink-muted">
          Statement
          <textarea
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            maxLength={300}
            rows={2}
            className="glass-input mt-1 w-full rounded-xl p-2 text-xs text-ink"
          />
        </label>

        <div className="mt-2.5 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-ink"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            Cancel
          </button>
          <button
            type="button"
            onClick={saveEdit}
            disabled={!statement.trim()}
            className="glass-btn-accent inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-50"
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Save
          </button>
        </div>
      </article>
    );
  }

  const label = CATEGORY_LABELS[point.category];
  const isGenericMissing =
    point.status === "missing" &&
    /not specified in the request/i.test(point.statement);
  const displayStatement =
    point.status === "missing" && point.statement.startsWith(`${label} `)
      ? point.statement.slice(label.length + 1).replace(/^./, (c) => c.toUpperCase())
      : point.statement;

  return (
    <article
      data-point-card={point.id}
      className={`group px-4 py-3 transition last:rounded-b-3xl ${
        isSelected
          ? "bg-white/12 ring-1 ring-inset ring-white/25"
          : "hover:bg-white/[0.05]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onSelect}
          className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {isGenericMissing ? (
            <span className="flex items-center gap-2 text-sm font-medium text-ink">
              <span>{label}</span>
              {point.edited && (
                <span className="text-[11px] font-medium text-ink-muted">
                  Edited
                </span>
              )}
            </span>
          ) : (
            <>
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[11px] font-medium text-ink-muted">
                  {label}
                </span>
                {point.conflict && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-medium text-rose-200">
                    <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                    Conflict detected
                  </span>
                )}
                {point.edited && (
                  <span className="text-[11px] font-medium text-ink">
                    Edited
                  </span>
                )}
              </div>

              <p className="text-[13.5px] font-medium leading-snug text-ink">
                {displayStatement}
              </p>

              {point.evidence.length > 0 && (
                <div className="flex flex-col gap-0.5 pt-0.5">
                  {point.evidence.map((ev, idx) => (
                    <span
                      key={`${ev.source}-${ev.replyIndex ?? "req"}-${ev.start}-${idx}`}
                      className="text-xs italic leading-relaxed text-ink-muted/90"
                    >
                      &ldquo;{ev.quote}&rdquo;
                      {ev.source === "reply" && ev.replyIndex !== null && (
                        <span className="ml-1.5 not-italic text-[11px] font-medium text-ink">
                          Reply #{ev.replyIndex + 1}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            type="button"
            onClick={startEdit}
            aria-label={`Edit point: ${point.statement}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-white/12 hover:text-ink sm:h-7 sm:w-7"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete point: ${point.statement}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-rose-500/20 hover:text-rose-300 sm:h-7 sm:w-7"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
