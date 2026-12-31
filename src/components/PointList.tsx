"use client";

import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type CategoryType,
} from "@/lib/categories";
import type { PointType, QuestionType, StatusType } from "@/lib/schema";
import type { StatusFilter } from "@/state/project";
import { GlassSelect } from "./GlassSelect";
import { PointCard } from "./PointCard";

const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({
  value: c,
  label: CATEGORY_LABELS[c],
}));

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusType; label: string }> = [
  { value: "confirmed", label: "Confirmed" },
  { value: "unclear", label: "Needs clarification" },
  { value: "missing", label: "Missing" },
];

interface PointListProps {
  points: PointType[];
  questions?: QuestionType[];
  statusFilter: StatusFilter;
  selectedPointId: string | null;
  onFilterChange: (filter: StatusFilter) => void;
  onSelectPoint: (pointId: string) => void;
  onAddPoint: (
    category: CategoryType,
    status: StatusType,
    statement: string
  ) => void;
  onUpdatePoint: (
    id: string,
    patch: Partial<Pick<PointType, "category" | "status" | "statement">>
  ) => void;
  onDeletePoint: (id: string) => void;
}

const COLUMNS: Array<{
  status: StatusType;
  heading: string;
  accent: string;
}> = [
  { status: "confirmed", heading: "Confirmed", accent: "text-emerald-300" },
  { status: "unclear", heading: "Needs clarification", accent: "text-amber-300" },
  { status: "missing", heading: "Missing", accent: "text-zinc-300" },
];

export function PointList({
  points,
  statusFilter,
  selectedPointId,
  onFilterChange,
  onSelectPoint,
  onAddPoint,
  onUpdatePoint,
  onDeletePoint,
}: PointListProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [newCategory, setNewCategory] = useState<CategoryType>("features");
  const [newStatus, setNewStatus] = useState<StatusType>("confirmed");
  const [newStatement, setNewStatement] = useState("");

  const { counts, grouped, conflictPoints } = useMemo(() => {
    const groups: Record<StatusType, PointType[]> = {
      confirmed: [],
      unclear: [],
      missing: [],
    };
    const conflicts: PointType[] = [];
    for (const p of points) {
      groups[p.status].push(p);
      if (p.conflict) conflicts.push(p);
    }

    return {
      counts: {
        all: points.length,
        confirmed: groups.confirmed.length,
        unclear: groups.unclear.length,
        conflict: conflicts.length,
        missing: groups.missing.length,
      },
      grouped: groups,
      conflictPoints: conflicts,
    };
  }, [points]);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newStatement.trim();
    if (!trimmed) return;
    onAddPoint(newCategory, newStatus, trimmed);
    setNewStatement("");
    setShowAdd(false);
  }

  const filterButtons: Array<{
    id: StatusFilter;
    label: string;
    count: number;
  }> = [
    { id: "confirmed", label: "Confirmed", count: counts.confirmed },
    { id: "unclear", label: "Needs clarification", count: counts.unclear },
    ...(counts.conflict > 0
      ? [{ id: "conflict" as const, label: "Conflict detected", count: counts.conflict }]
      : []),
    { id: "missing", label: "Missing", count: counts.missing },
    { id: "all", label: "All", count: counts.all },
  ];

  const visibleColumns =
    statusFilter === "all"
      ? COLUMNS
      : statusFilter === "conflict"
        ? [{ status: "unclear" as const, heading: "Conflict detected", accent: "text-rose-300" }]
        : COLUMNS.filter((c) => c.status === statusFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter points by status"
          className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {filterButtons.map((btn) => {
            const active = statusFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                aria-pressed={active}
                onClick={() => onFilterChange(btn.id)}
                className={`relative inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-0 sm:gap-1.5 sm:px-3 ${
                  active
                    ? "text-stone-950"
                    : "text-ink-muted hover:bg-white/10 hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="point-filter-pill"
                    transition={{ type: "spring", stiffness: 480, damping: 36 }}
                    className="glass-btn-ink absolute inset-0 rounded-full"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{btn.label}</span>{" "}
                <span
                  className={`relative z-10 text-[11px] tabular-nums ${
                    active ? "text-stone-700" : "text-ink-muted/75"
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="glass-pill inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-ink transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add point
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="glass-panel rounded-2xl p-4"
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="block text-xs font-medium text-ink-muted">
              <span className="mb-1 block">Category</span>
              <GlassSelect
                value={newCategory}
                onChange={setNewCategory}
                options={CATEGORY_OPTIONS}
                ariaLabel="New point category"
              />
            </div>
            <div className="block text-xs font-medium text-ink-muted">
              <span className="mb-1 block">Status</span>
              <GlassSelect
                value={newStatus}
                onChange={setNewStatus}
                options={STATUS_OPTIONS}
                ariaLabel="New point status"
              />
            </div>
          </div>
          <label className="mt-2.5 block text-xs font-medium text-ink-muted">
            Statement
            <input
              type="text"
              value={newStatement}
              onChange={(e) => setNewStatement(e.target.value)}
              maxLength={300}
              placeholder="Client confirmed 4 pages total"
              className="glass-input mt-1 w-full rounded-xl px-2.5 py-1.5 text-sm text-ink focus:border-accent focus:outline-2 focus:outline-accent/30"
            />
          </label>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-ink transition hover:bg-white/15"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newStatement.trim()}
              className="glass-btn-accent rounded-full px-3.5 py-1 text-xs font-semibold disabled:opacity-50"
            >
              Save point
            </button>
          </div>
        </form>
      )}

      {/* 3 calm unified smoked-glass sheets (matching Brief, Checklist, and Questions) */}
      <div
        className={
          statusFilter === "all"
            ? "grid grid-cols-1 gap-5 lg:grid-cols-3 lg:items-start"
            : "grid grid-cols-1 gap-4"
        }
      >
        {visibleColumns.map(({ status, heading, accent }) => {
          const list = statusFilter === "conflict" ? conflictPoints : grouped[status];
          return (
            <section
              key={status}
              aria-label={heading}
              className="glass-panel min-w-0 rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <h3 className={`text-[13px] font-semibold tracking-tight ${accent}`}>
                  {heading}
                </h3>
                <span className="text-xs tabular-nums text-ink-muted">
                  {list.length}
                </span>
              </div>

              {list.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-ink-muted">
                  None here.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.08]">
                  {list.map((point) => (
                    <PointCard
                      key={point.id}
                      point={point}
                      isSelected={point.id === selectedPointId}
                      onSelect={() => onSelectPoint(point.id)}
                      onUpdate={(patch) => onUpdatePoint(point.id, patch)}
                      onDelete={() => onDeletePoint(point.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
