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
import { clearProject, loadProject, saveProject } from "@/lib/storage";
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
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialAppState);
  const [announcement, setAnnouncement] = useState("");
  const latestProjectRef = useRef(state.project);

  useEffect(() => {
    latestProjectRef.current = state.project;
  }, [state.project]);

  useEffect(() => {
    const saved = loadProject();
    dispatch({ type: "HYDRATE", project: saved });
  }, []);

  // Debounce localStorage writes while flushing on unload so rapid edits stay snappy.
  useEffect(() => {
    if (!state.hydrated || !state.project) return;
    const projectToSave = state.project;
    const timer = window.setTimeout(() => {
      saveProject(projectToSave);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [state.hydrated, state.project]);

  useEffect(() => {
    const flush = () => {
      if (latestProjectRef.current) saveProject(latestProjectRef.current);
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  const announce = useCallback((message: string) => {
    setAnnouncement("");
    window.setTimeout(() => setAnnouncement(message), 20);
  }, []);

  const clearAndReset = useCallback(() => {
    latestProjectRef.current = null;
    clearProject();
    dispatch({ type: "RESET" });
    announce("Cleared project. Ready for a new request.");
  }, [announce]);

  const contextValue = useMemo(
    () => ({ state, dispatch, announcement, announce, clearAndReset }),
    [state, announcement, announce, clearAndReset]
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
