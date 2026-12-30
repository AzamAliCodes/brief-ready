"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSearch,
  FolderKanban,
  MessageSquareReply,
  MessageSquareText,
  Printer,
  RotateCcw,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatAll } from "@/lib/export";
import { playSound } from "@/lib/sound";
import { useProject } from "./ProjectProvider";
import { ProjectsDrawer } from "./ProjectsDrawer";

interface AppHeaderProps {
  mode?: "input" | "review";
}

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Paste raw text",
    desc: "Original email, chat message, or Hinglish note.",
    Icon: MessageSquareText,
    color: "text-ink",
  },
  {
    step: "2",
    title: "Verify quotes",
    desc: "Code checks every claim against the source and flags vague words.",
    Icon: FileSearch,
    color: "text-emerald-300",
  },
  {
    step: "3",
    title: "Clarify & ship",
    desc: "Edit and copy the brief, deliverables checklist, and ranked questions.",
    Icon: CheckCircle2,
    color: "text-amber-300",
  },
  {
    step: "4",
    title: "Merge client replies",
    desc: "Paste follow-up answers to resolve gaps with before/after diffs.",
    Icon: MessageSquareReply,
    color: "text-ink",
  },
] as const;

/**
 * Slim Liquid Glass top bar.
 * - On / and empty /review: Logo + "How it works" modal trigger
 * - On active /review/*: Logo + Draft badge + Home + Copy + Download .md + Start over
 */
export function AppHeader({ mode = "input" }: AppHeaderProps) {
  const router = useRouter();
  const { state, workspace, announce, clearAndReset } = useProject();
  const [copied, setCopied] = useState(false);
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [showProjects, setShowProjects] = useState(false);

  const showReviewActions = mode === "review" && Boolean(state.project);
  const projectCount = workspace.entries.length;

  useEffect(() => {
    if (!showHowItWorks) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setShowHowItWorks(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showHowItWorks]);

  async function handleCopyAll() {
    if (!state.project) return;
    const text = formatAll(state.project, "markdown");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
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
    setCopied(true);
    playSound("success");
    announce("Full pack copied to clipboard.");
    window.setTimeout(() => setCopied(false), 1800);
  }

  function handleDownload() {
    if (!state.project) return;
    const blob = new Blob([formatAll(state.project, "markdown")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "briefready-draft.md";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    playSound("success");
    announce("Downloaded briefready-draft.md.");
  }

  function handleConfirmClear() {
    setConfirmStartOver(false);
    clearAndReset();
    router.push("/");
  }

  return (
    <>
      <header className="sticky top-0 z-30 w-full px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <div
          className={`glass-dock mx-auto flex h-13 items-center justify-between gap-2 rounded-full px-2.5 sm:px-3.5 ${
            showReviewActions ? "max-w-[1280px]" : "max-w-[740px]"
          }`}
        >
          {/* Left: Brand Wordmark (links home) */}
          <Link
            href="/"
            className="inline-flex min-h-[36px] shrink-0 items-center rounded-full px-2.5 text-[15px] font-semibold tracking-tight text-ink transition hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-0"
          >
            BriefReady
          </Link>

          {/* Right: Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            {projectCount > 0 && (
              <button
                type="button"
                data-sound="open"
                onClick={() => setShowProjects(true)}
                aria-label={`Saved projects (${projectCount})`}
                title="Saved projects"
                className="glass-pill inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3"
              >
                <FolderKanban className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span className="hidden sm:inline">Projects</span>
                <span className="text-[10.5px] tabular-nums text-ink-muted">
                  {projectCount}
                </span>
              </button>
            )}
            {showReviewActions ? (
              <>
                <button
                  type="button"
                  data-sound="none"
                  onClick={handleCopyAll}
                  aria-label={copied ? "Copied full pack" : "Copy full pack"}
                  title="Copy full pack"
                  className="glass-pill inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {copied ? "Copied" : "Copy"}
                  </span>
                </button>

                <button
                  type="button"
                  data-sound="none"
                  onClick={handleDownload}
                  aria-label="Download Markdown"
                  title="Download .md"
                  className="glass-pill inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3"
                >
                  <Download className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span className="hidden sm:inline">Download .md</span>
                </button>

                <Link
                  href="/review/print"
                  aria-label="Print or save PDF"
                  title="Print / Save PDF"
                  className="glass-pill inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3"
                >
                  <Printer className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span className="hidden sm:inline">PDF</span>
                </Link>

                <button
                  type="button"
                  data-sound={confirmStartOver ? "close" : "open"}
                  onClick={() => setConfirmStartOver((v) => !v)}
                  aria-label="Start over"
                  title="Start over"
                  className="glass-btn-ink inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Start over</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-sound="open"
                onClick={() => setShowHowItWorks(true)}
                className="glass-pill inline-flex min-h-[34px] items-center rounded-full px-4 py-1.5 text-xs font-medium text-ink transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-0"
              >
                How it works
              </button>
            )}
          </div>
        </div>

        {/* Confirm Start Over Popover */}
        <AnimatePresence>
          {confirmStartOver && showReviewActions && (
            <div className="mx-auto flex max-w-[1280px] justify-end pt-2">
              <motion.div
                role="alertdialog"
                aria-label="Confirm starting over"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="glass-dock flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs"
              >
                <span className="font-medium text-ink">Clear this draft?</span>
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="min-h-[30px] rounded-full border border-white/40 bg-red-600/90 px-3 py-1 font-semibold text-white shadow-sm backdrop-blur-md transition hover:bg-red-700 sm:min-h-0"
                >
                  Yes, clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmStartOver(false)}
                  className="glass-pill min-h-[30px] rounded-full px-3 py-1 font-medium text-ink transition hover:bg-white/15 sm:min-h-0"
                >
                  Cancel
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </header>

      {/* How it works Liquid Glass Modal */}
      <AnimatePresence>
        {showHowItWorks && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setShowHowItWorks(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/34 p-4 backdrop-blur-[14px]"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="how-it-works-title"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[460px] rounded-3xl border border-white/25 bg-[linear-gradient(145deg,rgba(255,255,255,0.12)_0%,rgba(14,18,16,0.58)_52%,rgba(255,255,255,0.08)_100%)] p-5 shadow-[0_28px_72px_-16px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.38),inset_0_-1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl backdrop-saturate-[180%] sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2
                  id="how-it-works-title"
                  className="text-base font-semibold tracking-tight text-white"
                >
                  How it works
                </h2>
                <button
                  type="button"
                  data-sound="close"
                  onClick={() => setShowHowItWorks(false)}
                  aria-label="Close"
                  className="glass-pill inline-flex h-8 w-8 items-center justify-center rounded-full text-stone-200 transition hover:bg-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ol className="divide-y divide-white/12 overflow-hidden rounded-2xl border border-white/18 bg-black/22 backdrop-blur-md">
                {HOW_IT_WORKS_STEPS.map(({ step, title, desc, Icon, color }) => (
                  <li
                    key={step}
                    className="flex items-start gap-3 p-3.5"
                  >
                    <span
                      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/22 bg-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] ${color}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {step}. {title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-stone-200/90">
                        {desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <p className="mt-4 text-center text-[11px] leading-relaxed text-stone-200/85">
                Text is sent to Google&apos;s Gemini API and is not logged. Do
                not paste passwords or sensitive personal data.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProjectsDrawer
        open={showProjects}
        onClose={() => setShowProjects(false)}
      />
    </>
  );
}
