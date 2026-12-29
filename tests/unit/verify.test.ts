import { describe, expect, it } from "vitest";
import {
  findPrecedingNegation,
  hasUnsupportedNumberOrDate,
  locate,
  statementHasNegation,
} from "@/lib/verify";
import { findVagueTerms } from "@/lib/vague";

describe("locate", () => {
  it("matches exact phrases and returns exact offsets into original text", () => {
    const source = "Build a modern website quickly";
    const span = locate(source, "website");
    expect(span).toEqual({ start: 15, end: 22 });
    expect(source.slice(span!.start, span!.end)).toBe("website");
  });

  it("ignores case, repeated whitespace, and curly vs straight quotes", () => {
    const source = "We’d like   a “clean”\nlayout for   our shop.";
    const span = locate(source, `we'd like a "clean" layout`);
    expect(span).not.toBeNull();
    expect(source.slice(span!.start, span!.end)).toBe(
      "We’d like   a “clean”\nlayout"
    );
  });

  it("rejects partial word boundary cuts", () => {
    const source = "We need a dashboard and landing page.";
    expect(locate(source, "dash")).toBeNull();
    expect(locate(source, "board")).toBeNull();
    expect(locate(source, "dashboard")).not.toBeNull();
  });

  it("returns null for fabricated or empty quotes", () => {
    const source = "Build a modern website quickly";
    expect(locate(source, "e-commerce store")).toBeNull();
    expect(locate(source, "   ")).toBeNull();
  });

  it("supports Unicode / Hinglish text cleanly", () => {
    const source = "Humein ek वेबसाइट chahiye aur fees dikhani hai.";
    const span = locate(source, "वेबसाइट");
    expect(span).not.toBeNull();
    expect(source.slice(span!.start, span!.end)).toBe("वेबसाइट");
  });
});

describe("number and date preservation (Rule 2 helper)", () => {
  it("flags numbers or months absent from the supporting quote", () => {
    expect(hasUnsupportedNumberOrDate("5 pages needed", "several pages")).toBe(
      true
    );
    expect(
      hasUnsupportedNumberOrDate("Launch by 15 March", "launch next month")
    ).toBe(true);
    expect(hasUnsupportedNumberOrDate("5 pages needed", "5 pages")).toBe(false);
    expect(
      hasUnsupportedNumberOrDate("Launch by 15 March", "by 15 March")
    ).toBe(false);
  });
});

describe("negation detection (Rule 3 helper)", () => {
  it("detects preceding negation within the same clause", () => {
    const source = "Public menu site. No login needed for customers.";
    const loginStart = source.indexOf("login");
    const neg = findPrecedingNegation(source, loginStart);
    expect(neg).not.toBeNull();
    expect(source.slice(neg!.start, loginStart + 5)).toBe("No login");
  });

  it("does not leak negation across sentence boundaries", () => {
    const source = "No ads. Show menu pricing.";
    const menuStart = source.indexOf("menu");
    expect(findPrecedingNegation(source, menuStart)).toBeNull();
  });

  it("recognises negation inside statement", () => {
    expect(statementHasNegation("No customer login required")).toBe(true);
    expect(statementHasNegation("Login feature for customers")).toBe(false);
  });
});

describe("findVagueTerms", () => {
  it("finds multiple vague terms with categories and offsets", () => {
    const hits = findVagueTerms(
      "Build a modern, user  friendly website ASAP with a few extras."
    );
    expect(hits.map((h) => [h.term, h.category])).toEqual([
      ["modern", "design"],
      ["user friendly", "definition_of_done"],
      ["asap", "deadline"],
      ["a few", "features"],
    ]);
  });
});
