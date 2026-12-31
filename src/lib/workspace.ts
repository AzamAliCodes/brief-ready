import { z } from "zod";
import { loadProject, STORAGE_KEY } from "./storage";
import { Point, Project, Question, type PointType, type ProjectType } from "./schema";

export const WORKSPACE_STORAGE_KEY = "briefready:workspace:v2";
const MAX_PROJECTS = 25;
const MAX_SNAPSHOTS_PER_PROJECT = 20;

export const ProjectSnapshot = z.object({
  id: z.string(),
  label: z.string().max(120),
  createdAt: z.string(),
  replyCount: z.number().int().nonnegative(),
  points: z.array(Point),
  questions: z.array(Question),
});
export type ProjectSnapshotType = z.infer<typeof ProjectSnapshot>;

export const WorkspaceEntry = z.object({
  id: z.string(),
  title: z.string().max(120),
  updatedAt: z.string(),
  project: Project,
  snapshots: z.array(ProjectSnapshot),
});
export type WorkspaceEntryType = z.infer<typeof WorkspaceEntry>;

export const Workspace = z.object({
  version: z.literal(2),
  activeId: z.string().nullable(),
  entries: z.array(WorkspaceEntry),
});
export type WorkspaceType = z.infer<typeof Workspace>;

export interface SnapshotDiffItem {
  pointId: string;
  category: PointType["category"];
  kind: "added" | "removed" | "changed";
  before: PointType | null;
  after: PointType | null;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function deriveProjectTitle(project: ProjectType): string {
  const goal = project.points.find(
    (p) => p.category === "goal" && p.status === "confirmed"
  );
  const raw =
    goal?.statement?.trim() ||
    project.requestText.split(/\r?\n/)[0]?.trim() ||
    "Untitled brief";
  return raw.length > 52 ? `${raw.slice(0, 49).trimEnd()}…` : raw;
}

export function makeSnapshot(
  project: ProjectType,
  label: string,
  now = new Date().toISOString()
): ProjectSnapshotType {
  return {
    id: createId("snap"),
    label,
    createdAt: now,
    replyCount: project.replies.length,
    points: project.points,
    questions: project.questions,
  };
}

export function emptyWorkspace(): WorkspaceType {
  return { version: 2, activeId: null, entries: [] };
}

/**
 * Loads the multi-project workspace from localStorage.
 * Seamlessly migrates any legacy single-draft `briefready:project:v1` entry.
 */
export function loadWorkspace(): WorkspaceType {
  if (typeof window === "undefined") return emptyWorkspace();
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const valid = Workspace.safeParse(parsed);
      if (valid.success) return valid.data;
    }
  } catch {
    // Fall back to v1 migration below.
  }

  const legacy = loadProject();
  if (!legacy) return emptyWorkspace();

  const now = new Date().toISOString();
  const entry: WorkspaceEntryType = {
    id: createId("proj"),
    title: deriveProjectTitle(legacy),
    updatedAt: now,
    project: legacy,
    snapshots: [makeSnapshot(legacy, "Initial draft", now)],
  };
  return { version: 2, activeId: entry.id, entries: [entry] };
}

export function saveWorkspace(workspace: WorkspaceType): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(
      WORKSPACE_STORAGE_KEY,
      JSON.stringify(workspace)
    );
    const active = workspace.entries.find((e) => e.id === workspace.activeId);
    if (active) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(active.project));
    }
    return true;
  } catch {
    return false;
  }
}

export function addProjectEntry(
  workspace: WorkspaceType,
  project: ProjectType,
  title?: string,
  now = new Date().toISOString()
): { workspace: WorkspaceType; entryId: string } {
  const entryId = createId("proj");
  const entry: WorkspaceEntryType = {
    id: entryId,
    title: (title?.trim() || deriveProjectTitle(project)).slice(0, 120),
    updatedAt: now,
    project,
    snapshots: [makeSnapshot(project, "Initial analysis", now)],
  };
  const entries = [entry, ...workspace.entries].slice(0, MAX_PROJECTS);
  return {
    workspace: { version: 2, activeId: entryId, entries },
    entryId,
  };
}

export function updateActiveProject(
  workspace: WorkspaceType,
  project: ProjectType,
  snapshotLabel?: string,
  now = new Date().toISOString()
): WorkspaceType {
  if (!workspace.activeId) {
    return addProjectEntry(workspace, project, undefined, now).workspace;
  }
  const exists = workspace.entries.some((e) => e.id === workspace.activeId);
  if (!exists) {
    return addProjectEntry(workspace, project, undefined, now).workspace;
  }

  return {
    ...workspace,
    entries: workspace.entries.map((entry) => {
      if (entry.id !== workspace.activeId) return entry;
      const nextSnapshots = snapshotLabel
        ? [
            ...entry.snapshots,
            makeSnapshot(project, snapshotLabel, now),
          ].slice(-MAX_SNAPSHOTS_PER_PROJECT)
        : entry.snapshots;
      return {
        ...entry,
        updatedAt: now,
        project,
        snapshots: nextSnapshots,
      };
    }),
  };
}

export function renameProjectEntry(
  workspace: WorkspaceType,
  entryId: string,
  title: string
): WorkspaceType {
  const trimmed = title.trim().slice(0, 120);
  if (!trimmed) return workspace;
  return {
    ...workspace,
    entries: workspace.entries.map((e) =>
      e.id === entryId ? { ...e, title: trimmed } : e
    ),
  };
}

export function deleteProjectEntry(
  workspace: WorkspaceType,
  entryId: string
): WorkspaceType {
  const remaining = workspace.entries.filter((e) => e.id !== entryId);
  const nextActive =
    workspace.activeId === entryId
      ? (remaining[0]?.id ?? null)
      : workspace.activeId;
  return { version: 2, activeId: nextActive, entries: remaining };
}

export function filterWorkspaceEntries(
  entries: WorkspaceEntryType[],
  query: string
): WorkspaceEntryType[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter(
    (e) =>
      e.title.toLowerCase().includes(q) ||
      e.project.requestText.toLowerCase().includes(q)
  );
}

/**
 * Computes a clean point-by-point diff between two saved snapshots.
 */
export function diffSnapshots(
  from: ProjectSnapshotType,
  to: ProjectSnapshotType
): SnapshotDiffItem[] {
  const fromMap = new Map(from.points.map((p) => [p.id, p]));
  const toMap = new Map(to.points.map((p) => [p.id, p]));
  const diffs: SnapshotDiffItem[] = [];

  for (const [id, after] of toMap) {
    const before = fromMap.get(id);
    if (!before) {
      diffs.push({
        pointId: id,
        category: after.category,
        kind: "added",
        before: null,
        after,
      });
    } else if (
      before.status !== after.status ||
      before.statement !== after.statement ||
      before.category !== after.category ||
      before.evidence.length !== after.evidence.length
    ) {
      diffs.push({
        pointId: id,
        category: after.category,
        kind: "changed",
        before,
        after,
      });
    }
  }

  for (const [id, before] of fromMap) {
    if (!toMap.has(id)) {
      diffs.push({
        pointId: id,
        category: before.category,
        kind: "removed",
        before,
        after: null,
      });
    }
  }

  return diffs;
}
