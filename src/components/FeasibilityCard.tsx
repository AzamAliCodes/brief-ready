"use client";

import { AlertTriangle, CheckCircle2, ChevronDown, Gauge } from "lucide-react";
import { useState } from "react";
import type { FeasibilityReport } from "@/lib/feasibility";

const RATING_STYLE = {
  realistic: {
    text: "text-emerald-300",
    pill: "border-emerald-400/30 bg-emerald-500/15 text-emerald-200",
    Icon: CheckCircle2,
  },
  needs_scoping: {
    text: "text-amber-300",
    pill: "border-amber-400/30 bg-amber-500/15 text-amber-200",
    Icon: Gauge,
  },
  unrealistic: {
    text: "text-rose-300",
    pill: "border-rose-400/35 bg-rose-500/15 text-rose-200",
    Icon: AlertTriangle,
  },
} as const;

/**
 * Compact, calm feasibility summary on /review Overview showing whether
 * the client's ask is realistic and concrete Phase 1 compromises.
 */
export function FeasibilityCard({ report }: { report: FeasibilityReport }) {
  const [expanded, setExpanded] = useState(report.rating !== "realistic");
  const style = RATING_STYLE[report.rating];
  const Icon = style.Icon;

  return (
    <section
      aria-label="Feasibility check"
      className="glass-panel rounded-3xl px-4 py-3 sm:px-5"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-tight text-ink">
            Feasibility check
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${style.pill}`}
          >
            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{report.label}</span>
          </span>
        </div>

        {report.items.length > 0 && (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        )}
      </button>

      {expanded && report.items.length > 0 && (
        <ul className="mt-3 divide-y divide-white/[0.08] border-t border-white/10">
          {report.items.map((item) => (
            <li key={item.id} className="space-y-1 py-2.5 last:pb-1">
              <p className="text-xs font-medium leading-snug text-ink">
                {item.issue}
              </p>
              <p className="text-[11.5px] leading-relaxed text-emerald-200/90">
                <span className="font-semibold text-emerald-300">
                  Instead:{" "}
                </span>
                {item.compromise}
              </p>
            </li>
          ))}
        </ul>
      )}

      {expanded && report.items.length === 0 && (
        <p className="mt-2 border-t border-white/10 pt-2 text-xs text-ink-muted">
          No major scope, timeline, or budget red flags spotted in this request.
        </p>
      )}
    </section>
  );
}
