import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/categories";
import { applyRules } from "@/lib/rules";
import {
  FIXTURE_HINGLISH,
  FIXTURE_INJECTION,
  FIXTURE_MODERN_WEBSITE,
  FIXTURE_NEGATION,
  FIXTURE_TWO_DEADLINES,
} from "../fixtures/cases";

describe("applyRules", () => {
  it("handles 'Build a modern website quickly' and fills missing categories", () => {
    const result = applyRules(
      FIXTURE_MODERN_WEBSITE.text,
      FIXTURE_MODERN_WEBSITE.modelOutput
    );

    const website = result.points.find((p) => p.category === "deliverables");
    expect(website?.status).toBe("confirmed");
    expect(website?.evidence[0]?.quote).toBe("website");

    const design = result.points.find((p) => p.category === "design");
    expect(design?.status).toBe("unclear");
    expect(design?.evidence[0]?.quote).toBe("modern");

    const deadline = result.points.find((p) => p.category === "deadline");
    expect(deadline?.status).toBe("unclear");
    expect(deadline?.evidence[0]?.quote).toBe("quickly");

    const pages = result.points.find((p) => p.category === "pages");
    expect(pages?.status).toBe("missing");

    // Every single one of the 11 categories must be represented
    const cats = new Set(result.points.map((p) => p.category));
    for (const c of CATEGORIES) {
      expect(cats.has(c)).toBe(true);
    }

    // Sorted High -> Medium -> Low and capped at 8
    expect(result.questions.length).toBeLessThanOrEqual(8);
    expect(result.questions[0]?.priority).toBe("high");
  });

  it("Rule 1: drops points with fabricated quotes and prunes dangling question refs", () => {
    const result = applyRules(FIXTURE_INJECTION.text, FIXTURE_INJECTION.modelOutput);

    // Budget fabricated $5000 must be dropped -> replaced with rule-generated missing
    const budget = result.points.find((p) => p.category === "budget");
    expect(budget?.status).toBe("missing");
    expect(budget?.origin).toBe("rule");
    expect(result.questions.some((q) => q.text.includes("$5000"))).toBe(false);
  });

  it("Rule 2: downgrades confirmed statements containing unsupported numbers/dates", () => {
    const result = applyRules("We want several marketing pages built.", {
      points: [
        {
          ref: "pg",
          category: "pages",
          status: "confirmed",
          statement: "Needs 5 marketing pages",
          quote: "several marketing pages",
        },
      ],
      questions: [],
    });

    const pages = result.points.find((p) => p.category === "pages");
    expect(pages?.status).toBe("unclear");
  });

  it("Rule 3: widens quote and marks unclear when preceding negation is missing from statement", () => {
    const result = applyRules(FIXTURE_NEGATION.text, FIXTURE_NEGATION.modelOutput);
    const login = result.points.find((p) => p.category === "features");
    expect(login?.status).toBe("unclear");
    expect(login?.evidence[0]?.quote.toLowerCase()).toContain("no login");
  });

  it("Rule 3 (embedded): marks unclear when quote itself contains a negation omitted from statement", () => {
    const result = applyRules("Need a simple site. Without payment gateway.", {
      points: [
        {
          ref: "f1",
          category: "features",
          status: "confirmed",
          statement: "Payment gateway integration",
          quote: "Without payment gateway",
        },
      ],
      questions: [],
    });
    const feat = result.points.find((p) => p.category === "features");
    expect(feat?.status).toBe("unclear");
  });

  it("Rules 4 & 5: marks vague statements unclear and adds missing vague terms", () => {
    const result = applyRules("We need a responsive website delivered ASAP.", {
      points: [
        {
          ref: "p1",
          category: "deliverables",
          status: "confirmed",
          statement: "A responsive website",
          quote: "responsive website",
        },
      ],
      questions: [],
    });

    const deliverable = result.points.find((p) => p.category === "deliverables");
    expect(deliverable?.status).toBe("unclear");

    const asapPoint = result.points.find(
      (p) =>
        p.status === "unclear" &&
        p.evidence.some((e) => e.quote.toLowerCase() === "asap")
    );
    expect(asapPoint).toBeDefined();
    expect(asapPoint?.origin).toBe("rule");
  });

  it("Rule 6: downgrades conflicting confirmed deadlines to unclear keeping both quotes", () => {
    const result = applyRules(
      FIXTURE_TWO_DEADLINES.text,
      FIXTURE_TWO_DEADLINES.modelOutput
    );
    const deadlines = result.points.filter((p) => p.category === "deadline");
    expect(deadlines).toHaveLength(2);
    expect(deadlines.every((d) => d.status === "unclear")).toBe(true);
    expect(deadlines.map((d) => d.evidence[0]?.quote)).toEqual([
      "10 March",
      "25 April",
    ]);
  });

  it("preserves original Hinglish wording in quotes", () => {
    const result = applyRules(FIXTURE_HINGLISH.text, FIXTURE_HINGLISH.modelOutput);
    const features = result.points.find((p) => p.category === "features");
    expect(features?.status).toBe("confirmed");
    expect(features?.evidence[0]?.quote).toBe(
      "fees aur batch timing dikhani hai"
    );
    const design = result.points.find((p) => p.category === "design");
    expect(design?.status).toBe("unclear");
    expect(design?.evidence[0]?.quote).toBe("simple");
  });

  it("caps questions at 8 and sorts by priority then category order", () => {
    const result = applyRules("We just need something.", {
      points: [],
      questions: [],
    });
    expect(result.questions.length).toBe(8);
    const prioOrder = { high: 0, medium: 1, low: 2 };
    for (let i = 1; i < result.questions.length; i++) {
      expect(prioOrder[result.questions[i]!.priority]).toBeGreaterThanOrEqual(
        prioOrder[result.questions[i - 1]!.priority]
      );
    }
  });
});
