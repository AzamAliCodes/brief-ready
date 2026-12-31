"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import { useState } from "react";
import { CATEGORY_LABELS } from "@/lib/categories";
import { SAMPLE_REPLY } from "@/lib/sample";
import {
  MAX_REPLY_LENGTH,
  MIN_REPLY_LENGTH,
  type ChangeRecordType,
} from "@/lib/schema";
import { StatusBadge } from "./StatusBadge";

interface ReplyPanelProps {
  changes: ChangeRecordType[];
  lastResult?: { reply: string; changeCount: number } | null;
  importedReplyText?: string | null;
  isLoading: boolean;
  error: string | null;
  onSubmitReply: (replyText: string) => Promise<boolean> | boolean | void;
  onAcceptChange: (pointId: string) => void;
  onRejectChange: (pointId: string) => void;
  onDismissChanges: () => void;
  onSelectPoint: (pointId: string) => void;
}

export function ReplyPanel({
  changes,
  lastResult = null,
  importedReplyText = null,
  isLoading,
  error,
  onSubmitReply,
  onAcceptChange,
  onRejectChange,
  onDismissChanges,
  onSelectPoint,
}: ReplyPanelProps) {
  const [replyText, setReplyText] = useState("");
  const [hasEdited, setHasEdited] = useState(false);

  const displayedReply =
    !hasEdited && !replyText && importedReplyText ? importedReplyText : replyText;

  const canSubmit =
    !isLoading &&
    displayedReply.trim().length >= MIN_REPLY_LENGTH &&
    displayedReply.length <= MAX_REPLY_LENGTH;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    // Keep the user's entered text visible while merging and on error;
    // clear only after the merge succeeds.
    const result = await onSubmitReply(displayedReply);
    if (result === true) {
      setReplyText("");
      setHasEdited(true);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="glass-panel space-y-3 rounded-3xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="client-reply-textarea"
            className="text-sm font-medium text-ink"
          >
            Paste the client&apos;s reply
          </label>
          <button
            type="button"
            onClick={() => {
              setHasEdited(true);
              setReplyText(SAMPLE_REPLY);
            }}
            disabled={isLoading}
            className="glass-pill inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-ink transition hover:bg-white/15 disabled:opacity-50 sm:min-h-0"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Fill sample
          </button>
        </div>

        {!hasEdited && importedReplyText && (
          <p className="glass-teal rounded-2xl px-3 py-2 text-xs text-emerald-100">
            Imported answers from a client clarification link — review and click{" "}
            <strong>Update from reply</strong> to verify quotes and merge.
          </p>
        )}

        <textarea
          id="client-reply-textarea"
          value={displayedReply}
          onChange={(e) => {
            setHasEdited(true);
            setReplyText(e.target.value);
          }}
          disabled={isLoading}
          rows={4}
          placeholder="We need 4 pages (Home, Menu, About, Contact). Deadline is 15 March."
          className="glass-input w-full resize-y rounded-2xl p-3 text-base leading-relaxed text-ink placeholder:text-ink-muted/75 focus:border-white/35 focus:bg-black/50 focus:outline-2 focus:outline-white/15 disabled:opacity-60 sm:text-sm"
        />

        {error && (
          <div
            role="alert"
            className="glass-rose flex items-start gap-2 rounded-2xl p-3 text-xs text-rose-100"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-300"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-ink-muted">
            {isLoading
              ? "Keeping your text here until the merge finishes…"
              : "User-edited points require your approval before updating."}
          </p>
          <button
            type="submit"
            disabled={!canSubmit}
            className="glass-btn-accent inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Merging reply…</span>
              </>
            ) : (
              <>
                <span>Update from reply</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Clear summary showing the submitted reply right after merge finishes */}
      <AnimatePresence>
        {lastResult && !isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="glass-teal flex items-start gap-2.5 rounded-2xl p-3.5 text-xs text-emerald-100"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold">
                {lastResult.changeCount > 0
                  ? `Reply merged — ${lastResult.changeCount} point(s) updated or added.`
                  : "Reply saved — no existing points changed."}
              </p>
              <p className="whitespace-pre-wrap break-words text-emerald-100/85">
                &ldquo;{lastResult.reply}&rdquo;
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {changes.length > 0 && (
          <motion.section
            aria-label="Changes from client reply"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <h3 className="text-xs font-semibold text-ink-muted">
                Changes applied ({changes.length})
              </h3>
              <button
                type="button"
                onClick={onDismissChanges}
                className="text-xs font-medium text-ink-muted underline underline-offset-2 hover:text-ink"
              >
                Clear
              </button>
            </div>

            <div className="glass-panel divide-y divide-white/10 overflow-hidden rounded-3xl">
              {changes.map((change) => (
                <article
                  key={`${change.pointId}-${change.after.evidence.length}`}
                  className={`p-4 ${
                    change.needsAccept ? "bg-amber-500/10" : ""
                  }`}
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-muted">
                      {CATEGORY_LABELS[change.after.category]}
                    </span>
                    {change.needsAccept ? (
                      <span className="text-[11px] font-medium text-amber-300">
                        Edited · review update
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectPoint(change.pointId)}
                        className="text-[11px] font-medium text-accent underline underline-offset-2 hover:text-accent-hover"
                      >
                        Source
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="glass-rose rounded-2xl p-3">
                      <p className="mb-1 text-xs font-semibold text-rose-300">
                        Before
                      </p>
                      {change.before ? (
                        <>
                          <StatusBadge status={change.before.status} compact />
                          <p className="mt-1 text-sm leading-relaxed text-rose-200">
                            <s>{change.before.statement}</s>
                          </p>
                        </>
                      ) : (
                        <p className="text-xs italic text-rose-200/75">
                          New point
                        </p>
                      )}
                    </div>

                    <div className="glass-teal rounded-2xl p-3">
                      <p className="mb-1 text-xs font-semibold text-emerald-300">
                        After
                      </p>
                      <StatusBadge status={change.after.status} compact />
                      <p className="mt-1 text-sm leading-relaxed text-emerald-200">
                        {change.after.statement}
                      </p>
                      {change.after.evidence.length > 0 && (
                        <p className="mt-1 font-mono text-xs text-emerald-200/85">
                          &ldquo;
                          {
                            change.after.evidence[
                              change.after.evidence.length - 1
                            ]?.quote
                          }
                          &rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  {change.needsAccept && (
                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onRejectChange(change.pointId)}
                        className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-ink transition hover:bg-white/15"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => onAcceptChange(change.pointId)}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-emerald-600/80 px-3 py-1 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition hover:bg-teal-800"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Accept update
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
