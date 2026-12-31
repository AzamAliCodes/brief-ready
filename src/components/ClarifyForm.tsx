"use client";

import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  decodeClarifyPayloadAsync,
  encodeReplyImportUrlCompressed,
  formatClarifyReplyText,
  type ClarifyPayload,
} from "@/lib/clarify";
import type { PriorityType } from "@/lib/schema";
import { playSound } from "@/lib/sound";

const PRIORITY_STYLE: Record<PriorityType, { dot: string; label: string; text: string }> = {
  high: { dot: "bg-rose-400", label: "High", text: "text-rose-300" },
  medium: { dot: "bg-amber-400", label: "Medium", text: "text-amber-300" },
  low: { dot: "bg-zinc-400", label: "Low", text: "text-zinc-300" },
};

function subscribeHash(cb: () => void): () => void {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

function getHashSnapshot(): string {
  return window.location.hash;
}

function getServerHashSnapshot(): string {
  return "__SSR__";
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      return true;
    } catch {
      return false;
    } finally {
      document.body.removeChild(ta);
    }
  }
}

export function ClarifyForm() {
  const rawHash = useSyncExternalStore(
    subscribeHash,
    getHashSnapshot,
    getServerHashSnapshot
  );

  const [decoded, setDecoded] = useState<{
    hash: string;
    payload: ClarifyPayload | null;
  } | null>(null);

  useEffect(() => {
    if (rawHash === "__SSR__") return;
    let active = true;
    void decodeClarifyPayloadAsync(rawHash).then((result) => {
      if (active) setDecoded({ hash: rawHash, payload: result });
    });
    return () => {
      active = false;
    };
  }, [rawHash]);

  const isResolving = rawHash === "__SSR__" || decoded?.hash !== rawHash;
  const payload = decoded?.hash === rawHash ? decoded.payload : null;

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [notSure, setNotSure] = useState<Record<string, boolean>>({});
  const [generated, setGenerated] = useState<{
    replyText: string;
    importUrl: string;
  } | null>(null);
  const [copiedReply, setCopiedReply] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const answeredCount = useMemo(() => {
    if (!payload) return 0;
    return payload.questions.filter(
      (q) => notSure[q.id] || (answers[q.id]?.trim().length ?? 0) > 0
    ).length;
  }, [payload, answers, notSure]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!payload) return;
    const replyText = formatClarifyReplyText(
      payload.questions.map((q) => ({
        questionText: q.text,
        answer: answers[q.id] ?? "",
        notSure: Boolean(notSure[q.id]),
      }))
    );
    if (!replyText) return;
    const importUrl = await encodeReplyImportUrlCompressed(
      replyText,
      window.location.origin
    );
    setGenerated({ replyText, importUrl });
    playSound("success");
  }

  async function handleCopyReply() {
    if (!generated) return;
    await copyText(generated.replyText);
    setCopiedReply(true);
    playSound("success");
    window.setTimeout(() => setCopiedReply(false), 1800);
  }

  async function handleCopyImportLink() {
    if (!generated) return;
    await copyText(generated.importUrl);
    setCopiedLink(true);
    playSound("success");
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  if (isResolving) {
    return (
      <main className="mx-auto max-w-[700px] px-4 py-16 text-center text-sm text-ink-muted">
        Loading questions…
      </main>
    );
  }

  if (!payload) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-lg flex-col items-center justify-center px-4 text-center">
        <div className="glass-panel w-full rounded-3xl px-6 py-10">
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            Invalid clarification link
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            This link is missing its questions or was cut short when copied. Ask
            the sender to share a fresh link from BriefReady.
          </p>
          <Link
            href="/"
            className="glass-btn-accent mt-6 inline-flex items-center rounded-full px-5 py-2 text-sm font-semibold transition hover:opacity-90"
          >
            Go to BriefReady
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[720px] px-4 pt-6 pb-16 sm:px-6">
      <div className="mb-6 text-center">
        <p className="text-xs font-medium text-emerald-300">
          Quick clarification form · No sign-in required
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
          {payload.title || "Help us confirm a few project details"}
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Answer what you know — leave anything undecided as{" "}
          <span className="text-ink">Not sure yet</span>.
        </p>
      </div>

      <form onSubmit={handleGenerate} className="space-y-4">
        <ol className="glass-panel divide-y divide-white/10 rounded-3xl">
          {payload.questions.map((q, idx) => {
            const prio = PRIORITY_STYLE[q.priority];
            const isUnsure = Boolean(notSure[q.id]);
            return (
              <li key={q.id} className="space-y-2.5 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 w-5 shrink-0 font-mono text-xs tabular-nums text-ink-muted/70">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <label
                      htmlFor={`clarify-q-${q.id}`}
                      className="block text-sm font-medium leading-snug text-ink"
                    >
                      {q.text}
                    </label>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${prio.text}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${prio.dot}`}
                          aria-hidden="true"
                        />
                        {prio.label}
                      </span>
                      <span>{q.reason}</span>
                    </div>
                    {q.quote && (
                      <p className="mt-1 inline-block rounded-md border border-amber-400/30 bg-amber-500/12 px-2 py-0.5 text-[11.5px] text-amber-100">
                        Quoted: &ldquo;{q.quote}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                <div className="pl-0 sm:pl-8">
                  <textarea
                    id={`clarify-q-${q.id}`}
                    rows={2}
                    disabled={isUnsure}
                    value={answers[q.id] ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAnswers((prev) => ({ ...prev, [q.id]: val }));
                      setGenerated(null);
                    }}
                    placeholder={
                      isUnsure
                        ? "Marked as not sure yet"
                        : "Type your answer…"
                    }
                    className="glass-input w-full resize-y rounded-2xl px-3 py-2 text-base leading-relaxed text-ink placeholder:text-ink-muted/70 focus:border-white/35 focus:outline-2 focus:outline-white/15 disabled:opacity-50 sm:text-sm"
                  />
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="button"
                      aria-pressed={isUnsure}
                      onClick={() => {
                        setNotSure((prev) => ({ ...prev, [q.id]: !prev[q.id] }));
                        setGenerated(null);
                      }}
                      className={`inline-flex min-h-[30px] items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition sm:min-h-0 ${
                        isUnsure
                          ? "border-amber-300/45 bg-amber-500/20 text-amber-100"
                          : "border-white/15 bg-white/5 text-ink-muted hover:bg-white/10 hover:text-ink"
                      }`}
                    >
                      {isUnsure ? "✓ Not sure yet" : "Not sure yet"}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <span className="text-xs tabular-nums text-ink-muted">
            {answeredCount} of {payload.questions.length} answered
          </span>
          <button
            type="submit"
            disabled={answeredCount === 0}
            className="glass-btn-ink inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Generate reply</span>
          </button>
        </div>
      </form>

      {generated && (
        <section
          aria-label="Generated client reply"
          className="glass-teal mt-6 space-y-3 rounded-3xl p-5"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold text-emerald-100">
                Your reply is ready
              </h2>
              <p className="mt-0.5 text-xs text-emerald-100/80">
                Copy this reply back to the builder, or send the import link so
                it opens directly inside BriefReady.
              </p>
            </div>
          </div>

          <pre className="glass-input max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-2xl p-3 font-sans text-xs leading-relaxed text-ink">
            {generated.replyText}
          </pre>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-sound="none"
              onClick={handleCopyReply}
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20"
            >
              {copiedReply ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedReply ? "Reply copied" : "Copy reply"}
            </button>

            <button
              type="button"
              data-sound="none"
              onClick={handleCopyImportLink}
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              ) : (
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedLink ? "Import link copied" : "Copy import link"}
            </button>

            <Link
              href={generated.importUrl.replace(
                /^https?:\/\/[^/]+/,
                ""
              )}
              className="glass-btn-ink inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold hover:opacity-90"
            >
              <span>Open in BriefReady</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
