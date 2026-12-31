"use client";

import { Check, ExternalLink, Link2, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatQuestions } from "@/lib/export";
import { playSound } from "@/lib/sound";
import type { PriorityType, QuestionType } from "@/lib/schema";
import { CopyButton } from "./CopyButton";
import { GlassSelect } from "./GlassSelect";

const PRIORITY_OPTIONS: ReadonlyArray<{ value: PriorityType; label: string }> = [
  { value: "high", label: "High priority" },
  { value: "medium", label: "Medium priority" },
  { value: "low", label: "Low priority" },
];

const PRIORITY_META: Record<PriorityType, { dot: string; label: string; text: string }> = {
  high: { dot: "bg-rose-400", label: "High", text: "text-rose-300" },
  medium: { dot: "bg-amber-400", label: "Medium", text: "text-amber-300" },
  low: { dot: "bg-zinc-400", label: "Low", text: "text-zinc-300" },
};

interface QuestionListProps {
  questions: QuestionType[];
  onAdd: (text: string, priority: PriorityType, reason: string) => void;
  onUpdate: (
    id: string,
    patch: Partial<Pick<QuestionType, "text" | "priority" | "reason">>
  ) => void;
  onDelete: (id: string) => void;
  onSelectPoint: (pointId: string) => void;
  onCopyAnnounce: (msg: string) => void;
  getShareUrl?: () => string | Promise<string>;
}

export function QuestionList({
  questions,
  onAdd,
  onUpdate,
  onDelete,
  onSelectPoint,
  onCopyAnnounce,
  getShareUrl,
}: QuestionListProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [newText, setNewText] = useState("");
  const [newPriority, setNewPriority] = useState<PriorityType>("high");
  const [newReason, setNewReason] = useState("");
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const [sharePreviewPath, setSharePreviewPath] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editPriority, setEditPriority] = useState<PriorityType>("high");
  const [editReason, setEditReason] = useState("");

  async function handleShareLink() {
    if (!getShareUrl || questions.length === 0) return;
    const url = await getShareUrl();
    const previewPath = url.replace(/^https?:\/\/[^/]+/, "");
    setSharePreviewPath(previewPath);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } finally {
        document.body.removeChild(ta);
      }
    }
    setShareLinkCopied(true);
    playSound("success");
    onCopyAnnounce("Clarification link copied. Share it with your client.");
    window.setTimeout(() => setShareLinkCopied(false), 2400);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newText.trim()) return;
    onAdd(
      newText.trim(),
      newPriority,
      newReason.trim() || "Clarifies scope before build begins."
    );
    setNewText("");
    setNewReason("");
    setShowAdd(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-muted">
          Ordered by rework risk (High → Low).
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {getShareUrl && questions.length > 0 && (
            <button
              type="button"
              data-sound="none"
              onClick={handleShareLink}
              className="glass-pill inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-white/15 sm:min-h-0"
            >
              {shareLinkCopied ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              ) : (
                <Link2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              )}
              <span>{shareLinkCopied ? "Link copied" : "Share link"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="glass-pill inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-white/15 sm:min-h-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
          <CopyButton
            label="Copy"
            getText={() => formatQuestions(questions, "markdown")}
            onCopyAnnounce={onCopyAnnounce}
          />
        </div>
      </div>

      {sharePreviewPath && questions.length > 0 && (
        <div className="glass-teal flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs text-emerald-100">
          <span>
            Client link ready — contains only these open questions and short
            quotes (no private edits).
          </span>
          <Link
            href={sharePreviewPath}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-white underline underline-offset-2 hover:text-emerald-100"
          >
            <span>Open preview</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="glass-panel space-y-2.5 rounded-2xl p-4"
        >
          <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              maxLength={300}
              placeholder="Client question"
              className="glass-input rounded-xl px-2.5 py-1.5 text-sm text-ink"
            />
            <GlassSelect
              value={newPriority}
              onChange={setNewPriority}
              options={PRIORITY_OPTIONS}
              ariaLabel="New question priority"
            />
          </div>
          <input
            type="text"
            value={newReason}
            onChange={(e) => setNewReason(e.target.value)}
            maxLength={200}
            placeholder="One-line reason (why this prevents rework)"
            className="glass-input w-full rounded-xl px-2.5 py-1.5 text-xs text-ink"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newText.trim()}
              className="glass-btn-accent rounded-full px-3.5 py-1 text-xs font-semibold disabled:opacity-50"
            >
              Save question
            </button>
          </div>
        </form>
      )}

      {questions.length === 0 ? (
        <div className="glass-subtle rounded-3xl border border-dashed border-line-strong p-8 text-center text-sm text-ink-muted">
          No open questions.
        </div>
      ) : (
        <ol className="glass-panel divide-y divide-white/10 rounded-3xl">
          {questions.map((q, index) => {
            const isEditing = editingId === q.id;
            const prio = PRIORITY_META[q.priority];

            return (
              <li
                key={q.id}
                className="group px-4 py-3.5 transition first:rounded-t-3xl last:rounded-b-3xl hover:bg-white/[0.06]"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
                      <input
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="glass-input rounded-xl px-2.5 py-1.5 text-sm text-ink"
                      />
                      <GlassSelect
                        value={editPriority}
                        onChange={setEditPriority}
                        options={PRIORITY_OPTIONS}
                        ariaLabel="Question priority"
                      />
                    </div>
                    <input
                      type="text"
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      className="glass-input w-full rounded-xl px-2.5 py-1.5 text-xs text-ink"
                    />
                    <div className="flex justify-end gap-2">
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
                          if (!editText.trim()) return;
                          onUpdate(q.id, {
                            text: editText.trim(),
                            priority: editPriority,
                            reason: editReason.trim(),
                          });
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
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 w-5 shrink-0 font-mono text-xs tabular-nums text-ink-muted/70">
                      {String(index + 1).padStart(2, "0")}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-medium leading-snug text-ink">
                        {q.text}
                      </p>
                      <p className="text-xs leading-relaxed text-ink-muted">
                        {q.reason}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 pt-0.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${prio.text}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${prio.dot}`}
                            aria-hidden="true"
                          />
                          {prio.label}
                        </span>
                        {q.pointIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onSelectPoint(q.pointIds[0]!)}
                            className="font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
                          >
                            Source
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(q.id);
                          setEditText(q.text);
                          setEditPriority(q.priority);
                          setEditReason(q.reason);
                        }}
                        aria-label={`Edit question: ${q.text}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-white/12 hover:text-ink sm:h-7 sm:w-7"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(q.id)}
                        aria-label={`Delete question: ${q.text}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-rose-500/20 hover:text-rose-300 sm:h-7 sm:w-7"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
