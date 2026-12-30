"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { filterWorkspaceEntries } from "@/lib/workspace";
import { useProject } from "./ProjectProvider";

interface ProjectsDrawerProps {
  open: boolean;
  onClose: () => void;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "";
  }
}

export function ProjectsDrawer({ open, onClose }: ProjectsDrawerProps) {
  const router = useRouter();
  const { workspace, switchProject, renameProject, deleteProject } =
    useProject();
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const filtered = filterWorkspaceEntries(workspace.entries, query);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/38 backdrop-blur-[10px]"
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Saved projects"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-dock flex h-full w-full max-w-[360px] flex-col rounded-none border-y-0 border-r-0 p-5 sm:rounded-l-3xl"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <h2 className="text-sm font-semibold tracking-tight text-white">
                  Projects ({workspace.entries.length})
                </h2>
              </div>
              <button
                type="button"
                data-sound="close"
                onClick={onClose}
                aria-label="Close projects drawer"
                className="glass-pill inline-flex h-8 w-8 items-center justify-center rounded-full text-stone-200 hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative mb-3">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search saved briefs…"
                aria-label="Search saved briefs"
                className="glass-input w-full rounded-full py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-muted/75 focus:border-white/35 focus:outline-none"
              />
            </div>

            <Link
              href="/"
              onClick={onClose}
              className="glass-btn-ink mb-4 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New project request</span>
            </Link>

            <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
              {filtered.length === 0 ? (
                <p className="glass-subtle rounded-2xl p-6 text-center text-xs text-ink-muted">
                  {workspace.entries.length === 0
                    ? "No saved briefs yet. Analyse a request to save it here automatically."
                    : "No matching briefs found."}
                </p>
              ) : (
                filtered.map((entry) => {
                  const isActive = entry.id === workspace.activeId;
                  const confirmed = entry.project.points.filter(
                    (p) => p.status === "confirmed"
                  ).length;
                  const total = Math.max(1, entry.project.points.length);
                  const isEditing = editingId === entry.id;
                  const isDeleting = confirmDeleteId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className={`rounded-2xl border p-3 transition ${
                        isActive
                          ? "border-white/35 bg-white/14"
                          : "border-white/12 bg-white/[0.04] hover:bg-white/[0.08]"
                      }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            renameProject(entry.id, editTitle);
                            setEditingId(null);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            maxLength={120}
                            className="glass-input min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-xs text-ink"
                          />
                          <button
                            type="submit"
                            aria-label="Save name"
                            className="glass-btn-accent inline-flex h-7 w-7 items-center justify-center rounded-full"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel rename"
                            onClick={() => setEditingId(null)}
                            className="glass-pill inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-muted"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              switchProject(entry.id);
                              onClose();
                              router.push("/review");
                            }}
                            className="w-full text-left"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-1 text-xs font-semibold text-white">
                                {entry.title}
                              </p>
                              {isActive && (
                                <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-muted">
                              {entry.project.requestText}
                            </p>
                            <div className="mt-2 flex items-center justify-between text-[10.5px] tabular-nums text-ink-muted">
                              <span>
                                {confirmed}/{total} confirmed ·{" "}
                                {entry.project.replies.length} repl
                                {entry.project.replies.length === 1 ? "y" : "ies"}
                              </span>
                              <span>{formatShortDate(entry.updatedAt)}</span>
                            </div>
                          </button>

                          <div className="mt-2 flex items-center justify-end gap-1 border-t border-white/10 pt-2">
                            {isDeleting ? (
                              <>
                                <span className="mr-auto text-[11px] text-rose-200">
                                  Delete?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteProject(entry.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="rounded-full bg-red-600/90 px-2.5 py-0.5 text-[10.5px] font-semibold text-white hover:bg-red-700"
                                >
                                  Yes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="glass-pill rounded-full px-2.5 py-0.5 text-[10.5px] font-medium text-ink"
                                >
                                  No
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(entry.id);
                                    setEditTitle(entry.title);
                                  }}
                                  aria-label={`Rename ${entry.title}`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted hover:bg-white/12 hover:text-white"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(entry.id)}
                                  aria-label={`Delete ${entry.title}`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted hover:bg-rose-500/20 hover:text-rose-200"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
