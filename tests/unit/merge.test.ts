import { describe, expect, it } from "vitest";
import { applyAcceptedChange, mergeReply } from "@/lib/merge";
import type { ProjectType } from "@/lib/schema";
import { FIXTURE_CONFLICTING_REPLY } from "../fixtures/cases";

function makeProject(overrides?: Partial<ProjectType>): ProjectType {
  return {
    version: 1,
    requestText: "Need a site live by 15 March.",
    replies: [],
    points: [
      {
        id: "p1",
        category: "deadline",
        status: "confirmed",
        statement: "Launch deadline is 15 March",
        evidence: [
          {
            source: "request",
            replyIndex: null,
            quote: "15 March",
            start: 20,
            end: 28,
          },
        ],
        origin: "ai",
        edited: false,
      },
      {
        id: "p2",
        category: "pages",
        status: "missing",
        statement: "Pages not specified",
        evidence: [],
        origin: "rule",
        edited: false,
      },
    ],
    questions: [
      {
        id: "q1",
        pointIds: ["p2"],
        text: "Which pages do you need?",
        priority: "high",
        reason: "Page count drives scope.",
      },
    ],
    briefOverrides: {},
    ...overrides,
  };
}

describe("mergeReply", () => {
  it("resolves missing points, removes answered questions, and adds new points", () => {
    const project = makeProject();
    const reply = "We need 3 pages: Home, Menu, Contact. Budget is $2000.";
    const res = mergeReply(project, reply, {
      updates: [
        {
          targetPointId: "p2",
          category: "pages",
          status: "confirmed",
          statement: "3 pages: Home, Menu, Contact",
          quote: "3 pages: Home, Menu, Contact",
        },
        {
          targetPointId: null,
          category: "budget",
          status: "confirmed",
          statement: "Budget is $2000",
          quote: "Budget is $2000",
        },
      ],
      newQuestions: [],
    });

    const pages = res.points.find((p) => p.id === "p2");
    expect(pages?.status).toBe("confirmed");
    expect(pages?.evidence[0]?.source).toBe("reply");
    expect(pages?.evidence[0]?.replyIndex).toBe(0);

    const budget = res.points.find((p) => p.category === "budget");
    expect(budget?.status).toBe("confirmed");

    // q1 was linked solely to p2 which is now confirmed -> removed
    expect(res.questions.some((q) => q.id === "q1")).toBe(false);
    expect(res.changes).toHaveLength(2);
  });

  it("marks conflicting confirmed points unclear and keeps BOTH quotes", () => {
    const project = makeProject();
    const reply = "Actually, we need launch by 30 April instead.";
    const res = mergeReply(project, reply, FIXTURE_CONFLICTING_REPLY);

    const deadline = res.points.find((p) => p.id === "p1");
    expect(deadline?.status).toBe("unclear");
    expect(deadline?.evidence).toHaveLength(2);
    expect(deadline?.evidence.map((e) => e.quote)).toEqual([
      "15 March",
      "30 April",
    ]);
    expect(res.changes[0]?.needsAccept).toBe(false);
  });

  it("never overwrites user-edited points without explicit Accept", () => {
    const project = makeProject({
      points: [
        {
          id: "p1",
          category: "deadline",
          status: "confirmed",
          statement: "Locked deadline: 15 March",
          evidence: [],
          origin: "user",
          edited: true,
        },
      ],
    });
    const reply = "Let's move it to 30 April.";
    const res = mergeReply(project, reply, FIXTURE_CONFLICTING_REPLY);

    const deadline = res.points.find((p) => p.id === "p1");
    expect(deadline?.statement).toBe("Locked deadline: 15 March");
    expect(res.changes[0]?.needsAccept).toBe(true);

    // Accepting applies the proposed change
    const accepted = applyAcceptedChange(res.points, res.changes[0]!);
    expect(accepted.find((p) => p.id === "p1")?.status).toBe("unclear");
  });

  it("drops reply updates whose quotes cannot be verified against the reply", () => {
    const project = makeProject();
    const res = mergeReply(project, "Thanks, sounds good!", {
      updates: [
        {
          targetPointId: "p2",
          category: "pages",
          status: "confirmed",
          statement: "10 pages",
          quote: "10 pages", // not in reply
        },
      ],
      newQuestions: [],
    });

    expect(res.changes).toHaveLength(0);
    expect(res.points.find((p) => p.id === "p2")?.status).toBe("missing");
  });
});
