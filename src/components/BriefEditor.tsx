"use client";

import { Check, Pencil, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { CategoryType } from "@/lib/categories";
import { deriveBrief } from "@/lib/derive";
import { formatBrief } from "@/lib/export";
import type { ProjectType } from "@/lib/schema";
import { CopyButton } from "./CopyButton";

interface BriefEditorProps {
  project: ProjectType;
  onSaveOverride: (category: CategoryType, text: string) => void;
  onClearOverride: (category: CategoryType) => void;
  onCopyAnnounce: (msg: string) => void;
}

export function BriefEditor({
  project,
  onSaveOverride,
  onClearOverride,
  onCopyAnnounce,
}: BriefEditorProps) {
  const sections = useMemo(() => deriveBrief(project), [project]);
  const [editingCat, setEditingCat] = useState<CategoryType | null>(null);
  const [draft, setDraft] = useState("");

  function beginEdit(category: CategoryType, currentText: string) {
    setEditingCat(category);
    setDraft(currentText === "To be confirmed" ? "" : currentText);
  }

  function save(category: CategoryType) {
    onSaveOverride(category, draft);
    setEditingCat(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-muted">
          Built from confirmed points only. Unsettled fields stay{" "}
          <span className="font-medium text-ink">To be confirmed</span>.
        </p>
        <CopyButton
          label="Copy"
          getText={() => formatBrief(project, "markdown")}
          onCopyAnnounce={onCopyAnnounce}
        />
      </div>

      <dl className="glass-panel divide-y divide-white/10 overflow-hidden rounded-3xl">
        {sections.map((section) => {
          const isEditing = editingCat === section.category;
          const isUnsettled =
            !section.isOverridden && section.text === "To be confirmed";

          return (
            <div
              key={section.category}
              className="group grid gap-1.5 px-4 py-3.5 sm:grid-cols-[155px_minmax(0,1fr)_auto] sm:items-start sm:gap-4"
            >
              <dt className="flex items-center gap-2 pt-0.5 text-xs font-medium text-ink-muted">
                <span>{section.label}</span>
                {section.isOverridden && (
                  <span className="text-[10px] font-medium text-zinc-300">
                    Edited
                  </span>
                )}
              </dt>

              <dd className="min-w-0">
                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={3}
                      placeholder="Enter confirmed brief text (leave empty to revert)"
                      className="glass-input w-full rounded-xl p-2.5 text-base text-ink focus:border-accent focus:outline-2 focus:outline-accent/30 sm:p-2 sm:text-sm"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCat(null)}
                        className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-ink transition hover:bg-white/15"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => save(section.category)}
                        className="glass-btn-accent inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold hover:opacity-90"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Save override
                      </button>
                    </div>
                  </div>
                ) : (
                  <p
                    className={`whitespace-pre-wrap text-sm leading-relaxed ${
                      isUnsettled
                        ? "glass-subtle inline-block rounded-full border border-dashed border-white/25 px-3 py-0.5 italic text-ink-muted"
                        : "text-ink"
                    }`}
                  >
                    {section.text}
                  </p>
                )}
              </dd>

              {!isEditing && (
                <div className="flex shrink-0 items-center justify-end gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  {section.isOverridden && (
                    <button
                      type="button"
                      onClick={() => onClearOverride(section.category)}
                      title="Reset to derived value"
                      aria-label={`Reset ${section.label} to derived value`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-white/12 hover:text-ink sm:h-7 sm:w-7"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => beginEdit(section.category, section.text)}
                    aria-label={`Edit ${section.label}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-white/12 hover:text-ink sm:h-7 sm:w-7"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </dl>
    </div>
  );
}
