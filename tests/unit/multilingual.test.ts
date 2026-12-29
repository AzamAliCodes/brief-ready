import { describe, expect, it } from "vitest";
import { deriveChecklist } from "@/lib/derive";
import { applyRules } from "@/lib/rules";
import type { ProjectType } from "@/lib/schema";
import { findVagueTerms } from "@/lib/vague";
import {
  enforceQuoteSafety,
  findPrecedingNegation,
  findTrailingNegation,
  statementHasNegation,
} from "@/lib/verify";

interface VagueBenchmarkCase {
  id: string;
  lang: "en" | "hinglish" | "mixed" | "devanagari";
  text: string;
  expectedTerms: string[];
}

/**
 * 32-prompt multilingual benchmark covering English, Latin Hinglish,
 * Devanagari-mixed WhatsApp requests, and false-positive trap prompts.
 */
const VAGUE_BENCHMARK: readonly VagueBenchmarkCase[] = [
  // English baseline
  { id: "en-01", lang: "en", text: "Build a modern website quickly.", expectedTerms: ["modern", "quickly"] },
  { id: "en-02", lang: "en", text: "Make the app clean and user friendly ASAP.", expectedTerms: ["clean", "user friendly", "asap"] },
  { id: "en-03", lang: "en", text: "We need a scalable, secure portal soon.", expectedTerms: ["scalable", "secure", "soon"] },
  { id: "en-04", lang: "en", text: "Add a few basic pages similar to Stripe.", expectedTerms: ["a few", "basic", "similar to"] },
  { id: "en-05", lang: "en", text: "Attractive responsive landing page, fast load.", expectedTerms: ["attractive", "responsive", "fast"] },

  // Hinglish deadline & urgency
  { id: "hi-01", lang: "hinglish", text: "Bhai website jaldi chahiye.", expectedTerms: ["jaldi"] },
  { id: "hi-02", lang: "hinglish", text: "Jitna jaldi ho sake live kar do.", expectedTerms: ["jitna jaldi ho sake"] },
  { id: "hi-03", lang: "hinglish", text: "Landing page fatafat bana do.", expectedTerms: ["fatafat"] },
  { id: "hi-04", lang: "hinglish", text: "Thoda jaldi launch karna hai, payment baad me.", expectedTerms: ["thoda jaldi", "baad me"] },
  { id: "hi-05", lang: "hinglish", text: "Is week demo dikhana hai, baaki aaram se.", expectedTerms: ["is week", "aaram se"] },
  { id: "hi-06", lang: "hinglish", text: "Agle week tak chahiye, jaldi se start karo.", expectedTerms: ["agle week", "jaldi se"] },

  // Hinglish budget
  { id: "hi-07", lang: "hinglish", text: "Koi sasta sa solution batao.", expectedTerms: ["sasta sa"] },
  { id: "hi-08", lang: "hinglish", text: "Kam budget hai mera, best price dena.", expectedTerms: ["kam budget", "best price"] },
  { id: "hi-09", lang: "hinglish", text: "Reasonable price mein app banao, approx 10 pages.", expectedTerms: ["reasonable price", "approx"] },
  { id: "hi-10", lang: "hinglish", text: "Low budget project hai, lagbhag ready chahiye.", expectedTerms: ["low budget", "lagbhag"] },

  // Hinglish design
  { id: "hi-11", lang: "hinglish", text: "Simple sa aur clean sa design rakho.", expectedTerms: ["simple sa", "clean sa"] },
  { id: "hi-12", lang: "hinglish", text: "Website modern type aur trendy honi chahiye.", expectedTerms: ["modern type", "trendy"] },
  { id: "hi-13", lang: "hinglish", text: "Home page acha dikhe aur classy lage.", expectedTerms: ["acha dikhe", "classy"] },
  { id: "hi-14", lang: "hinglish", text: "Bro accha dikhe, ekdum minimal look dena.", expectedTerms: ["accha dikhe", "minimal look"] },
  { id: "hi-15", lang: "hinglish", text: "Bakery ke liye cool sa aur sundar sa site.", expectedTerms: ["cool sa", "sundar sa"] },
  { id: "hi-16", lang: "hinglish", text: "Coaching banner badhiya dikhe mobile pe.", expectedTerms: ["badhiya dikhe"] },

  // Hinglish features & scope
  { id: "hi-17", lang: "hinglish", text: "Normal features chahiye — contact wagera.", expectedTerms: ["normal features", "wagera"] },
  { id: "hi-18", lang: "hinglish", text: "Gallery wagera wagera add kar dena.", expectedTerms: ["wagera wagera"] },
  { id: "hi-19", lang: "hinglish", text: "Basic sa dashboard, baaki sab aage dekh lenge.", expectedTerms: ["basic sa", "baaki sab", "aage dekh lenge"] },
  { id: "hi-20", lang: "hinglish", text: "Thoda bahut animation etc etc rakhna.", expectedTerms: ["thoda bahut", "etc etc"] },

  // Hinglish definition of done
  { id: "hi-21", lang: "hinglish", text: "App smooth chale aur bina bug ho.", expectedTerms: ["smooth chale", "bina bug"] },
  { id: "hi-22", lang: "hinglish", text: "Site fast chale, checkout fast ho, no bugs.", expectedTerms: ["fast chale", "fast ho", "no bugs"] },

  // Mixed English + Hinglish + Devanagari
  { id: "mx-01", lang: "mixed", text: "We need a simple sa bakery site, menu dikhana hai, budget around 20k.", expectedTerms: ["simple sa", "around"] },
  { id: "mx-02", lang: "devanagari", text: "हमें एक सिंपल वेबसाइट जल्दी चाहिए, सस्ता हो और गैलरी वगैरह।", expectedTerms: ["सिंपल", "जल्दी", "सस्ता", "वगैरह"] },

  // False-positive traps (exact clear specs / English words containing Hinglish substrings)
  { id: "fp-01", lang: "en", text: "Build a binary matrix viewer matching the 15 March launch spec.", expectedTerms: [] },
  { id: "fp-02", lang: "en", text: "Pages: Home, Menu, About, Contact. Deadline: 30 April 2027.", expectedTerms: [] },
  { id: "fp-03", lang: "en", text: "Material format table with exact budget of INR 45,000.", expectedTerms: [] },
];

describe("multilingual vague-term benchmark (32 prompts)", () => {
  it("achieves 100% precision, 100% recall, and exact raw offsets", () => {
    let tp = 0;
    let fp = 0;
    let fn = 0;

    for (const c of VAGUE_BENCHMARK) {
      const hits = findVagueTerms(c.text);
      const foundTerms = hits.map((h) => h.term);

      for (const h of hits) {
        expect(c.text.slice(h.start, h.end)).toBe(h.quote);
      }

      const expectedSet = new Set(c.expectedTerms);
      const foundSet = new Set(foundTerms);

      for (const term of foundSet) {
        if (expectedSet.has(term)) tp += 1;
        else fp += 1;
      }
      for (const term of expectedSet) {
        if (!foundSet.has(term)) fn += 1;
      }

      expect(foundTerms, `Case ${c.id}: "${c.text}"`).toEqual(c.expectedTerms);
    }

    const precision = tp / (tp + fp);
    const recall = tp / (tp + fn);
    expect(precision).toBe(1);
    expect(recall).toBe(1);
  });

  it("prefers longer Hinglish phrases over overlapping short tokens", () => {
    const hits = findVagueTerms("Jitna jaldi ho sake, simple sa design.");
    expect(hits.map((h) => h.term)).toEqual(["jitna jaldi ho sake", "simple sa"]);
    expect(hits.every((h) => h.lang === "hinglish")).toBe(true);
  });
});

describe("Hinglish & Devanagari negation safety", () => {
  it("detects Hinglish preceding negations without leaking across sentences", () => {
    const src = "Bina login ke menu site. Contact form chahiye.";
    expect(findPrecedingNegation(src, src.indexOf("login"))).not.toBeNull();
    expect(findPrecedingNegation(src, src.indexOf("Contact"))).toBeNull();
  });

  it("detects Hinglish trailing negations and stops at commas", () => {
    const src = "Customer login nahi chahiye, menu dikhana hai.";
    const loginEnd = src.indexOf("login") + "login".length;
    const neg = findTrailingNegation(src, loginEnd);
    expect(neg).not.toBeNull();
    expect(src.slice(src.indexOf("login"), neg!.end)).toBe("login nahi chahiye");

    const src2 = "Show menu, login nahi chahiye.";
    const menuEnd = src2.indexOf("menu") + "menu".length;
    expect(findTrailingNegation(src2, menuEnd)).toBeNull();
  });

  it("widens quote rightward when enforceQuoteSafety catches trailing negation", () => {
    const src = "Online payment mat dalna, sirf catalogue chahiye.";
    const start = src.indexOf("payment");
    const end = start + "payment".length;
    const checked = enforceQuoteSafety({
      sourceText: src,
      start,
      end,
      status: "confirmed",
      statement: "Online payment integration",
      hasVagueTerm: () => false,
    });
    expect(checked.status).toBe("unclear");
    expect(checked.quote).toBe("payment mat dalna");
    expect(src.slice(checked.start, checked.end)).toBe("payment mat dalna");
  });

  it("recognises Devanagari and Hinglish negations in statements", () => {
    expect(statementHasNegation("Login nahi chahiye")).toBe(true);
    expect(statementHasNegation("Bina payment gateway ke")).toBe(true);
    expect(statementHasNegation("Admin panel mat rakhna")).toBe(true);
    expect(statementHasNegation("लॉगिन नहीं चाहिए")).toBe(true);
    expect(statementHasNegation("Menu page for bakery")).toBe(false);
  });

  it("excludes Hinglish negated constraints from the deliverables checklist", () => {
    const project: ProjectType = {
      version: 1,
      requestText: "Bakery site with menu. Login nahi chahiye. Bina payment ke.",
      replies: [],
      points: [
        {
          id: "p1",
          category: "features",
          status: "confirmed",
          statement: "Customers can view the menu",
          evidence: [{ source: "request", replyIndex: null, quote: "menu", start: 17, end: 21 }],
          origin: "ai",
          edited: false,
        },
        {
          id: "p2",
          category: "features",
          status: "confirmed",
          statement: "Login nahi chahiye",
          evidence: [{ source: "request", replyIndex: null, quote: "Login nahi chahiye", start: 23, end: 41 }],
          origin: "ai",
          edited: false,
        },
        {
          id: "p3",
          category: "features",
          status: "confirmed",
          statement: "Bina payment integration",
          evidence: [{ source: "request", replyIndex: null, quote: "Bina payment", start: 43, end: 55 }],
          origin: "ai",
          edited: false,
        },
      ],
      questions: [],
      briefOverrides: {},
    };
    const checklist = deriveChecklist(project);
    expect(checklist.map((c) => c.pointId)).toEqual(["p1"]);
  });

  it("flags Hinglish vague terms end-to-end inside applyRules()", () => {
    const res = applyRules("Bhai simple sa site jaldi bana do, sasta ho aur gallery wagera.", {
      points: [
        {
          ref: "p1",
          category: "deliverables",
          status: "confirmed",
          statement: "Website banani hai",
          quote: "site",
        },
      ],
      questions: [],
    });
    const ruleQuotes = res.points
      .filter((p) => p.origin === "rule" && p.status === "unclear")
      .map((p) => p.evidence[0]?.quote.toLowerCase());
    expect(ruleQuotes).toEqual(
      expect.arrayContaining(["simple sa", "jaldi", "sasta", "wagera"])
    );
  });
});
