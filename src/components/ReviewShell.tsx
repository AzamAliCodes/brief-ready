"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { createSampleProject } from "@/lib/sample";
import { AppHeader } from "./AppHeader";
import { useProject } from "./ProjectProvider";
import { ResultDock } from "./ResultDock";
import { SourcePanel } from "./SourcePanel";

export function ReviewShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, dispatch, announce } = useProject();
  const isOverview = pathname === "/review";
  const isPrint = pathname === "/review/print";

  const clarity = useMemo(() => {
    const pts = state.project?.points ?? [];
    let confirmed = 0;
    let unclear = 0;
    let conflict = 0;
    let missing = 0;
    for (const p of pts) {
      if (p.conflict) conflict += 1;
      else if (p.status === "confirmed") confirmed += 1;
      else if (p.status === "unclear") unclear += 1;
      else missing += 1;
    }
    const total = Math.max(1, confirmed + unclear + conflict + missing);
    return {
      confirmed,
      unclear,
      conflict,
      missing,
      okPct: (confirmed / total) * 100,
      warnPct: (unclear / total) * 100,
      conflictPct: (conflict / total) * 100,
      missPct: (missing / total) * 100,
    };
  }, [state.project]);

  function handleLoadDemo() {
    dispatch({
      type: "LOAD_PROJECT",
      project: createSampleProject(),
      isSample: true,
    });
    announce("Loaded saved sample demo result.");
  }

  if (isPrint) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen text-ink">
      <AppHeader mode="review" />

      {!state.hydrated ? (
        <main className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-ink-muted">
          Loading workspace…
        </main>
      ) : !state.project ? (
        <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
          <div className="glass-panel w-full rounded-3xl px-6 py-10">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              No active brief yet
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              Paste a client request first, or open the saved sample demo to
              explore the review workspace.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="glass-btn-accent rounded-full px-5 py-2 text-sm font-semibold transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Paste a request
              </Link>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="glass-pill rounded-full px-5 py-2 text-sm font-medium text-ink transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Try saved sample demo
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-[1220px] px-3.5 pt-4 pb-[max(6.25rem,calc(env(safe-area-inset-bottom)+5.5rem))] sm:px-6 sm:pt-5 sm:pb-28">
          {state.isSample && (
            <div className="mb-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-amber-200/90">
              <span>
                <strong className="font-semibold text-amber-200">
                  Sample demo result:
                </strong>{" "}
                Pre-saved example loaded offline.
              </span>
              <Link
                href="/"
                className="font-medium text-amber-100 underline decoration-amber-300/60 underline-offset-2 hover:text-white"
              >
                Paste your own request
              </Link>
            </div>
          )}

          {/* Subtle hairline scope-clarity progress strip (no heavy extra card) */}
          <div className="mb-4 px-1">
            <div
              className="flex h-1.5 w-full gap-[3px] overflow-hidden rounded-full bg-white/10"
              role="img"
              aria-label={`${clarity.confirmed} confirmed, ${clarity.unclear} needs clarification, ${clarity.conflict} conflict detected, ${clarity.missing} missing`}
            >
              {clarity.confirmed > 0 && (
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${clarity.okPct}%` }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full bg-emerald-400"
                />
              )}
              {clarity.unclear > 0 && (
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${clarity.warnPct}%` }}
                  transition={{
                    duration: 0.45,
                    delay: 0.05,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="h-full rounded-full bg-amber-400"
                />
              )}
              {clarity.conflict > 0 && (
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${clarity.conflictPct}%` }}
                  transition={{
                    duration: 0.45,
                    delay: 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="h-full rounded-full bg-rose-400"
                />
              )}
              {clarity.missing > 0 && (
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${clarity.missPct}%` }}
                  transition={{
                    duration: 0.45,
                    delay: 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="h-full rounded-full bg-zinc-400/60"
                />
              )}
            </div>
            {!isOverview && (
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[11.5px] tabular-nums text-ink-muted">
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                    aria-hidden="true"
                  />
                  {clarity.confirmed} Confirmed
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-amber-400"
                    aria-hidden="true"
                  />
                  {clarity.unclear} Needs clarification
                </span>
                {clarity.conflict > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-rose-400"
                      aria-hidden="true"
                    />
                    {clarity.conflict} Conflict detected
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-zinc-300">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-zinc-400"
                    aria-hidden="true"
                  />
                  {clarity.missing} Missing
                </span>
              </div>
            )}
          </div>

          {isOverview ? (
            <div className="space-y-6">
              <SourcePanel
                variant="hero"
                requestText={state.project.requestText}
                replies={state.project.replies}
                points={state.project.points}
                selectedPointId={state.selectedPointId}
                onSelectPoint={(id) =>
                  dispatch({ type: "SELECT_POINT", pointId: id })
                }
              />
              <section aria-label="BriefReady review workspace" className="min-w-0">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={pathname}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {children}
                  </motion.div>
                </AnimatePresence>
              </section>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,38%)_minmax(0,62%)] lg:items-start lg:gap-7">
              <SourcePanel
                variant="sidebar"
                requestText={state.project.requestText}
                replies={state.project.replies}
                points={state.project.points}
                selectedPointId={state.selectedPointId}
                onSelectPoint={(id) =>
                  dispatch({ type: "SELECT_POINT", pointId: id })
                }
              />
              <section aria-label="BriefReady review workspace" className="min-w-0">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={pathname}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {children}
                  </motion.div>
                </AnimatePresence>
              </section>
            </div>
          )}
        </main>
      )}

      {state.hydrated && state.project && (
        <ResultDock
          project={state.project}
          pendingChangesCount={state.pendingChanges.length}
        />
      )}
    </div>
  );
}
