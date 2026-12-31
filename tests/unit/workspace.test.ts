import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY } from "@/lib/storage";
import type { ProjectType } from "@/lib/schema";
import {
  addProjectEntry,
  deleteProjectEntry,
  diffSnapshots,
  emptyWorkspace,
  filterWorkspaceEntries,
  loadWorkspace,
  makeSnapshot,
  renameProjectEntry,
  saveWorkspace,
  updateActiveProject,
  WORKSPACE_STORAGE_KEY,
} from "@/lib/workspace";

function makeProject(goal: string, requestText: string): ProjectType {
  return {
    version: 1,
    requestText,
    replies: [],
    points: [
      {
        id: "p1",
        category: "goal",
        status: "confirmed",
        statement: goal,
        evidence: [{ source: "request", replyIndex: null, quote: goal, start: 0, end: goal.length }],
        origin: "ai",
        edited: false,
      },
    ],
    questions: [],
    briefOverrides: {},
  };
}

describe("multi-project workspace and reply history", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("migrates legacy single-draft v1 storage into a v2 workspace with initial snapshot", () => {
    const legacy = makeProject("Bakery site", "Bakery site with menu.");
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const ws = loadWorkspace();
    expect(ws.version).toBe(2);
    expect(ws.entries).toHaveLength(1);
    expect(ws.activeId).toBe(ws.entries[0]?.id);
    expect(ws.entries[0]?.title).toBe("Bakery site");
    expect(ws.entries[0]?.snapshots).toHaveLength(1);
  });

  it("supports adding, renaming, searching, persisting, and deleting projects", () => {
    const p1 = makeProject("Sunrise Bakes", "Sunrise Bakes menu site.");
    const p2 = makeProject("Gym App", "Gym App for booking classes.");

    let ws = addProjectEntry(emptyWorkspace(), p1).workspace;
    const added = addProjectEntry(ws, p2);
    ws = added.workspace;
    expect(ws.entries).toHaveLength(2);

    ws = renameProjectEntry(ws, added.entryId, "FitClub Booking");
    expect(ws.entries[0]?.title).toBe("FitClub Booking");

    expect(filterWorkspaceEntries(ws.entries, "bakery")).toHaveLength(0);
    expect(filterWorkspaceEntries(ws.entries, "sunrise")).toHaveLength(1);
    expect(filterWorkspaceEntries(ws.entries, "fitclub")).toHaveLength(1);

    expect(saveWorkspace(ws)).toBe(true);
    expect(window.localStorage.getItem(WORKSPACE_STORAGE_KEY)).not.toBeNull();
    expect(loadWorkspace().entries).toHaveLength(2);

    ws = deleteProjectEntry(ws, added.entryId);
    expect(ws.entries).toHaveLength(1);
    expect(ws.activeId).toBe(ws.entries[0]?.id);
  });

  it("records reply snapshots and computes accurate diffs between versions", () => {
    const p1 = makeProject("Bakery site", "Bakery site quickly.");
    let ws = addProjectEntry(emptyWorkspace(), p1).workspace;

    const updated: ProjectType = {
      ...p1,
      replies: ["Deadline is 15 March 2027."],
      points: [
        ...p1.points,
        {
          id: "p2",
          category: "deadline",
          status: "confirmed",
          statement: "Deadline is 15 March 2027",
          evidence: [{ source: "reply", replyIndex: 0, quote: "15 March 2027", start: 12, end: 25 }],
          origin: "ai",
          edited: false,
        },
      ],
    };

    ws = updateActiveProject(ws, updated, "After reply #1");
    const entry = ws.entries[0]!;
    expect(entry.snapshots).toHaveLength(2);

    const v1 = entry.snapshots[0]!;
    const v2 = entry.snapshots[1]!;
    const diffs = diffSnapshots(v1, v2);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]?.kind).toBe("added");
    expect(diffs[0]?.after?.statement).toBe("Deadline is 15 March 2027");

    const v3 = makeSnapshot(
      {
        ...updated,
        points: updated.points.map((p) =>
          p.id === "p2" ? { ...p, statement: "Deadline moved to 30 April" } : p
        ),
      },
      "After reply #2"
    );
    const diffs2 = diffSnapshots(v2, v3);
    expect(diffs2).toHaveLength(1);
    expect(diffs2[0]?.kind).toBe("changed");
  });
});
