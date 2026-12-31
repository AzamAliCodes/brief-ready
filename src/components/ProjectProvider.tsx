"use client";

import { MotionConfig } from "framer-motion";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { clearProject } from "@/lib/storage";
import {
  addProjectEntry,
  deleteProjectEntry,
  emptyWorkspace,
  loadWorkspace,
  renameProjectEntry,
  saveWorkspace,
  updateActiveProject,
  type ProjectSnapshotType,
  type WorkspaceType,
} from "@/lib/workspace";
import {
  appReducer,
  initialAppState,
  type AppAction,
  type AppState,
} from "@/state/project";

interface ProjectContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  announcement: string;
  announce: (message: string) => void;
  clearAndReset: () => void;
  workspace: WorkspaceType;
  activeSnapshots: ProjectSnapshotType[];
  switchProject: (entryId: string) => void;
  renameProject: (entryId: string, title: string) => void;
  deleteProject: (entryId: string) => void;
  restoreSnapshot: (snapshotId: string) => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [state, rawDispatch] = useReducer(appReducer, initialAppState);
  const [workspace, setWorkspace] = useState<WorkspaceType>(emptyWorkspace);
  const [announcement, setAnnouncement] = useState("");
  const latestWorkspaceRef = useRef<WorkspaceType>(workspace);
  const dirtyWorkspaceRef = useRef(false);
  const isSampleRef = useRef(false);

  useEffect(() => {
    latestWorkspaceRef.current = workspace;
  }, [workspace]);

  useEffect(() => {
    isSampleRef.current = state.isSample;
  }, [state.isSample]);

  useEffect(() => {
    const hadV2 =
      typeof window !== "undefined" &&
      window.localStorage.getItem("briefready:workspace:v2") !== null;
    const ws = loadWorkspace();
    const active = ws.entries.find((e) => e.id === ws.activeId) ?? null;
    if (ws.entries.length > 0 && !hadV2) {
      dirtyWorkspaceRef.current = true;
    }
    latestWorkspaceRef.current = ws;
    // Schedule workspace sync cleanly outside synchronous effect body
    queueMicrotask(() => setWorkspace(ws));
    rawDispatch({ type: "HYDRATE", project: active?.project ?? null });
  }, []);

  // Debounce workspace persistence while flushing on pagehide (only when dirty
  // so an untouched empty tab never overwrites another tab's saved workspace).
  useEffect(() => {
    if (!state.hydrated || !dirtyWorkspaceRef.current) return;
    const timer = window.setTimeout(() => {
      saveWorkspace(workspace);
      dirtyWorkspaceRef.current = false;
    }, 120);
    return () => window.clearTimeout(timer);
  }, [state.hydrated, workspace]);

  useEffect(() => {
    const flush = () => {
      if (!dirtyWorkspaceRef.current) return;
      saveWorkspace(latestWorkspaceRef.current);
      dirtyWorkspaceRef.current = false;
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  // Keep workspace entry synced whenever state.project updates (skip sample demos)
  useEffect(() => {
    if (!state.hydrated || !state.project || state.isSample) return;
    const proj = state.project;
    queueMicrotask(() => {
      setWorkspace((prev) => {
        const active = prev.entries.find((e) => e.id === prev.activeId);
        if (active?.project === proj) return prev;
        dirtyWorkspaceRef.current = true;
        return updateActiveProject(prev, proj);
      });
    });
  }, [state.hydrated, state.project, state.isSample]);

  const dispatch = useCallback<React.Dispatch<AppAction>>((action) => {
    rawDispatch(action);
    if (action.type === "LOAD_PROJECT" && !action.isSample) {
      isSampleRef.current = false;
      dirtyWorkspaceRef.current = true;
      setWorkspace(
        (prev) => addProjectEntry(prev, action.project).workspace
      );
    } else if (action.type === "APPLY_REPLY_RESULT" && !isSampleRef.current) {
      setWorkspace((prev) => {
        const active = prev.entries.find((e) => e.id === prev.activeId);
        if (!active) return prev;
        dirtyWorkspaceRef.current = true;
        const nextProject = {
          ...active.project,
          replies: [...active.project.replies, action.reply],
          points: action.points,
          questions: action.questions,
        };
        return updateActiveProject(
          prev,
          nextProject,
          `After reply #${nextProject.replies.length}`
        );
      });
    }
  }, []);

  const announce = useCallback((message: string) => {
    setAnnouncement("");
    window.setTimeout(() => setAnnouncement(message), 20);
  }, []);

  const clearAndReset = useCallback(() => {
    clearProject();
    rawDispatch({ type: "RESET" });
    setWorkspace((prev) => {
      const next = { ...prev, activeId: null };
      latestWorkspaceRef.current = next;
      dirtyWorkspaceRef.current = false;
      saveWorkspace(next);
      return next;
    });
    announce("Cleared active draft. Other saved projects remain in Projects.");
  }, [announce]);

  const switchProject = useCallback(
    (entryId: string) => {
      const entry = latestWorkspaceRef.current.entries.find(
        (e) => e.id === entryId
      );
      if (!entry) return;
      isSampleRef.current = false;
      dirtyWorkspaceRef.current = true;
      setWorkspace((prev) => ({ ...prev, activeId: entryId }));
      rawDispatch({
        type: "LOAD_PROJECT",
        project: entry.project,
        isSample: false,
      });
      announce(`Opened project "${entry.title}".`);
    },
    [announce]
  );

  const renameProject = useCallback(
    (entryId: string, title: string) => {
      dirtyWorkspaceRef.current = true;
      setWorkspace((prev) => renameProjectEntry(prev, entryId, title));
      announce("Project renamed.");
    },
    [announce]
  );

  const deleteProject = useCallback(
    (entryId: string) => {
      const wasActive = latestWorkspaceRef.current.activeId === entryId;
      dirtyWorkspaceRef.current = true;
      setWorkspace((prev) => {
        const next = deleteProjectEntry(prev, entryId);
        if (next.entries.length === 0) {
          clearProject();
        }
        if (wasActive) {
          const fallback = next.entries.find((e) => e.id === next.activeId);
          rawDispatch({
            type: fallback ? "LOAD_PROJECT" : "RESET",
            ...(fallback ? { project: fallback.project, isSample: false } : {}),
          } as AppAction);
        }
        return next;
      });
      announce("Project deleted.");
    },
    [announce]
  );

  const restoreSnapshot = useCallback(
    (snapshotId: string) => {
      const ws = latestWorkspaceRef.current;
      const entry = ws.entries.find((e) => e.id === ws.activeId);
      if (!entry) return;
      const snap = entry.snapshots.find((s) => s.id === snapshotId);
      if (!snap) return;

      const restoredProject = {
        ...entry.project,
        replies: entry.project.replies.slice(0, snap.replyCount),
        points: snap.points,
        questions: snap.questions,
      };
      rawDispatch({
        type: "LOAD_PROJECT",
        project: restoredProject,
        isSample: false,
      });
      dirtyWorkspaceRef.current = true;
      setWorkspace((prev) =>
        updateActiveProject(prev, restoredProject, `Restored: ${snap.label}`)
      );
      announce(`Restored version "${snap.label}".`);
    },
    [announce]
  );

  const activeSnapshots = useMemo(() => {
    const active = workspace.entries.find((e) => e.id === workspace.activeId);
    return active?.snapshots ?? [];
  }, [workspace]);

  const contextValue = useMemo(
    () => ({
      state,
      dispatch,
      announcement,
      announce,
      clearAndReset,
      workspace,
      activeSnapshots,
      switchProject,
      renameProject,
      deleteProject,
      restoreSnapshot,
    }),
    [
      state,
      dispatch,
      announcement,
      announce,
      clearAndReset,
      workspace,
      activeSnapshots,
      switchProject,
      renameProject,
      deleteProject,
      restoreSnapshot,
    ]
  );

  return (
    <MotionConfig reducedMotion="user">
      <ProjectContext.Provider value={contextValue}>
        <div role="status" aria-live="polite" className="sr-only">
          {announcement}
        </div>
        {children}
      </ProjectContext.Provider>
    </MotionConfig>
  );
}

export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error("useProject must be used inside <ProjectProvider>.");
  }
  return ctx;
}
