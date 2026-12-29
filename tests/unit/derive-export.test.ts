import { describe, expect, it } from "vitest";
import { deriveBrief, deriveChecklist } from "@/lib/derive";
import {
  formatAll,
  formatBrief,
  formatChecklist,
  formatQuestions,
} from "@/lib/export";
import type { ProjectType } from "@/lib/schema";

const projectFixture: ProjectType = {
  version: 1,
  requestText: "Need a bakery website with online menu and clean design.",
  replies: [],
  points: [
    {
      id: "p1",
      category: "deliverables",
      status: "confirmed",
      statement: "Bakery website",
      evidence: [],
      origin: "ai",
      edited: false,
    },
    {
      id: "p2",
      category: "features",
      status: "confirmed",
      statement: "Online menu display",
      evidence: [],
      origin: "ai",
      edited: false,
    },
    {
      id: "p3",
      category: "design",
      status: "unclear",
      statement: "Clean design (vague)",
      evidence: [],
      origin: "ai",
      edited: false,
    },
  ],
  questions: [
    {
      id: "q1",
      pointIds: ["p3"],
      text: "Do you have brand guidelines?",
      priority: "medium",
      reason: "Aligns look and feel.",
    },
  ],
  briefOverrides: {
    "cat:goal": "Increase local foot traffic",
    "chk:p2": "Interactive menu with prices",
  },
};

describe("deriveBrief & deriveChecklist", () => {
  it("lists confirmed statements, uses 'To be confirmed' otherwise, and respects overrides", () => {
    const sections = deriveBrief(projectFixture);
    expect(sections).toHaveLength(11);

    const goal = sections.find((s) => s.category === "goal");
    expect(goal?.text).toBe("Increase local foot traffic");
    expect(goal?.isOverridden).toBe(true);

    const deliverables = sections.find((s) => s.category === "deliverables");
    expect(deliverables?.text).toBe("Bakery website");
    expect(deliverables?.isOverridden).toBe(false);

    const design = sections.find((s) => s.category === "design");
    expect(design?.text).toBe("To be confirmed"); // unclear must NOT leak into brief!

    const budget = sections.find((s) => s.category === "budget");
    expect(budget?.text).toBe("To be confirmed");
  });

  it("includes only confirmed, non-negated deliverables and features in the checklist", () => {
    const withNegation: ProjectType = {
      ...projectFixture,
      points: [
        ...projectFixture.points,
        {
          id: "p4",
          category: "features",
          status: "confirmed",
          statement: "No customer login required",
          evidence: [],
          origin: "ai",
          edited: false,
        },
      ],
    };
    const items = deriveChecklist(withNegation);
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.text)).toEqual([
      "Bakery website",
      "Interactive menu with prices",
    ]);
    expect(items[1]?.isOverridden).toBe(true);

    // Negation still appears in the Brief under Features
    const featuresSection = deriveBrief(withNegation).find(
      (s) => s.category === "features"
    );
    expect(featuresSection?.text).toContain("No customer login required");
  });
});

describe("export formatters", () => {
  it("renders markdown and plain text cleanly", () => {
    expect(formatBrief(projectFixture, "markdown")).toContain(
      "## Goal *(edited)*\nIncrease local foot traffic"
    );
    expect(formatBrief(projectFixture, "plain")).toContain("TO BE CONFIRMED".toLowerCase().replace("to be confirmed", "To be confirmed"));
    expect(formatChecklist(projectFixture, "markdown")).toContain(
      "- [ ] Interactive menu with prices *(edited)*"
    );
    expect(formatChecklist(projectFixture, "plain")).toContain(
      "[ ] Bakery website"
    );
    expect(formatQuestions(projectFixture.questions, "markdown")).toContain(
      "**[MEDIUM]** Do you have brand guidelines?"
    );
    expect(formatAll(projectFixture, "markdown")).toContain(
      "# Deliverables Checklist (Draft)"
    );
  });
});
