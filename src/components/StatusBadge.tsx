"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, HelpCircle } from "lucide-react";
import type { StatusType } from "@/lib/schema";

const STATUS_META: Record<
  StatusType,
  {
    label: string;
    className: string;
    Icon: typeof CheckCircle2;
  }
> = {
  confirmed: {
    label: "Confirmed",
    className: "text-emerald-300",
    Icon: CheckCircle2,
  },
  unclear: {
    label: "Needs clarification",
    className: "text-amber-300",
    Icon: HelpCircle,
  },
  missing: {
    label: "Missing",
    className: "text-zinc-300",
    Icon: CircleDashed,
  },
};

export function StatusBadge({
  status,
  conflict = false,
  compact = false,
}: {
  status: StatusType;
  conflict?: boolean;
  compact?: boolean;
}) {
  if (conflict) {
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1 font-medium text-rose-300 ${
          compact ? "text-[11px]" : "text-xs"
        }`}
      >
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Conflict detected</span>
      </span>
    );
  }
  const { label, className, Icon } = STATUS_META[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 font-medium ${className} ${
        compact ? "text-[11px]" : "text-xs"
      }`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
