import type { CategoryType } from "./categories";
import { locateAll } from "./verify";

export interface VagueTermEntry {
  term: string;
  category: CategoryType;
  lang: "en" | "hinglish";
}

/**
 * Curated English, Hinglish, and Devanagari vague-term mapping.
 * Sorted longest-first so multi-word phrases (e.g. "jitna jaldi ho sake",
 * "simple sa", "user friendly") always win over shorter overlapping tokens.
 */
const RAW_VAGUE_TERMS: readonly VagueTermEntry[] = [
  // English — PRD Section 10 baseline
  { term: "not too complicated", category: "features", lang: "en" },
  { term: "user friendly", category: "definition_of_done", lang: "en" },
  { term: "user-friendly", category: "definition_of_done", lang: "en" },
  { term: "professional", category: "design", lang: "en" },
  { term: "kind of like", category: "features", lang: "en" },
  { term: "similar to", category: "features", lang: "en" },
  { term: "very strong", category: "definition_of_done", lang: "en" },
  { term: "attractive", category: "design", lang: "en" },
  { term: "responsive", category: "definition_of_done", lang: "en" },
  { term: "colourful", category: "design", lang: "en" },
  { term: "colorful", category: "design", lang: "en" },
  { term: "scalable", category: "definition_of_done", lang: "en" },
  { term: "premium", category: "design", lang: "en" },
  { term: "minimal", category: "design", lang: "en" },
  { term: "quickly", category: "deadline", lang: "en" },
  { term: "unique", category: "design", lang: "en" },
  { term: "modern", category: "design", lang: "en" },
  { term: "simple", category: "design", lang: "en" },
  { term: "secure", category: "definition_of_done", lang: "en" },
  { term: "a few", category: "features", lang: "en" },
  { term: "clean", category: "design", lang: "en" },
  { term: "basic", category: "features", lang: "en" },
  { term: "nice", category: "design", lang: "en" },
  { term: "soon", category: "deadline", lang: "en" },
  { term: "asap", category: "deadline", lang: "en" },
  { term: "fast", category: "definition_of_done", lang: "en" },
  { term: "some", category: "features", lang: "en" },
  { term: "etc", category: "features", lang: "en" },

  // Hinglish & Devanagari — high-signal informal scoping phrases
  { term: "jitna jaldi ho sake", category: "deadline", lang: "hinglish" },
  { term: "jitna jaldi", category: "deadline", lang: "hinglish" },
  { term: "thoda jaldi", category: "deadline", lang: "hinglish" },
  { term: "jaldi se", category: "deadline", lang: "hinglish" },
  { term: "fatafat", category: "deadline", lang: "hinglish" },
  { term: "jaldi", category: "deadline", lang: "hinglish" },
  { term: "baad mein", category: "deadline", lang: "hinglish" },
  { term: "baad me", category: "deadline", lang: "hinglish" },
  { term: "aaram se", category: "deadline", lang: "hinglish" },
  { term: "is week", category: "deadline", lang: "hinglish" },
  { term: "agle week", category: "deadline", lang: "hinglish" },
  { term: "जल्दी", category: "deadline", lang: "hinglish" },

  { term: "reasonable price", category: "budget", lang: "hinglish" },
  { term: "kam budget", category: "budget", lang: "hinglish" },
  { term: "low budget", category: "budget", lang: "hinglish" },
  { term: "best price", category: "budget", lang: "hinglish" },
  { term: "sasta sa", category: "budget", lang: "hinglish" },
  { term: "sasta", category: "budget", lang: "hinglish" },
  { term: "approximately", category: "budget", lang: "hinglish" },
  { term: "approx", category: "budget", lang: "hinglish" },
  { term: "around", category: "budget", lang: "hinglish" },
  { term: "lagbhag", category: "budget", lang: "hinglish" },
  { term: "सस्ता", category: "budget", lang: "hinglish" },

  { term: "modern type", category: "design", lang: "hinglish" },
  { term: "simple sa", category: "design", lang: "hinglish" },
  { term: "clean sa", category: "design", lang: "hinglish" },
  { term: "accha dikhe", category: "design", lang: "hinglish" },
  { term: "achha dikhe", category: "design", lang: "hinglish" },
  { term: "acha dikhe", category: "design", lang: "hinglish" },
  { term: "badhiya dikhe", category: "design", lang: "hinglish" },
  { term: "cool sa", category: "design", lang: "hinglish" },
  { term: "sundar sa", category: "design", lang: "hinglish" },
  { term: "minimal look", category: "design", lang: "hinglish" },
  { term: "trendy", category: "design", lang: "hinglish" },
  { term: "classy", category: "design", lang: "hinglish" },
  { term: "सिंपल", category: "design", lang: "hinglish" },

  { term: "normal features", category: "features", lang: "hinglish" },
  { term: "wagera wagera", category: "features", lang: "hinglish" },
  { term: "aage dekh lenge", category: "features", lang: "hinglish" },
  { term: "baaki sab", category: "features", lang: "hinglish" },
  { term: "thoda bahut", category: "features", lang: "hinglish" },
  { term: "basic sa", category: "features", lang: "hinglish" },
  { term: "etc etc", category: "features", lang: "hinglish" },
  { term: "wagerah", category: "features", lang: "hinglish" },
  { term: "wagera", category: "features", lang: "hinglish" },
  { term: "vagerah", category: "features", lang: "hinglish" },
  { term: "vagera", category: "features", lang: "hinglish" },
  { term: "वगैरह", category: "features", lang: "hinglish" },

  { term: "smooth chale", category: "definition_of_done", lang: "hinglish" },
  { term: "fast chale", category: "definition_of_done", lang: "hinglish" },
  { term: "accha chale", category: "definition_of_done", lang: "hinglish" },
  { term: "acha chale", category: "definition_of_done", lang: "hinglish" },
  { term: "bina bug", category: "definition_of_done", lang: "hinglish" },
  { term: "fast ho", category: "definition_of_done", lang: "hinglish" },
  { term: "no bugs", category: "definition_of_done", lang: "hinglish" },
];

export const VAGUE_TERMS: readonly VagueTermEntry[] = [...RAW_VAGUE_TERMS].sort(
  (a, b) => b.term.length - a.term.length
);

export interface FoundVagueTerm {
  term: string;
  category: CategoryType;
  lang: "en" | "hinglish";
  quote: string;
  start: number;
  end: number;
}

export function findVagueTerms(text: string): FoundVagueTerm[] {
  const results: FoundVagueTerm[] = [];
  const usedRanges: Array<{ start: number; end: number }> = [];

  for (const entry of VAGUE_TERMS) {
    const matches = locateAll(text, entry.term);
    for (const m of matches) {
      const overlaps = usedRanges.some(
        (r) => m.start < r.end && m.end > r.start
      );
      if (overlaps) continue;
      usedRanges.push({ start: m.start, end: m.end });
      results.push({
        term: entry.term,
        category: entry.category,
        lang: entry.lang,
        quote: text.slice(m.start, m.end),
        start: m.start,
        end: m.end,
      });
    }
  }

  // Flag open-ended product analogies like "like Netflix", "like Airbnb", "like Instagram"
  const analogyRegex = /\blike\s+([A-Z][A-Za-z0-9]*(?:\s+[A-Z][A-Za-z0-9]*)?)\b/g;
  let analogyMatch: RegExpExecArray | null;
  while ((analogyMatch = analogyRegex.exec(text)) !== null) {
    const start = analogyMatch.index;
    const quote = analogyMatch[0];
    const end = start + quote.length;
    const overlaps = usedRanges.some((r) => start < r.end && end > r.start);
    if (overlaps) continue;
    usedRanges.push({ start, end });
    results.push({
      term: quote.toLowerCase(),
      category: /airbnb|figma|apple|dribbble/i.test(analogyMatch[1] ?? "")
        ? "design"
        : "features",
      lang: "en",
      quote,
      start,
      end,
    });
  }

  return results.sort((a, b) => a.start - b.start);
}

export function findVagueTermInStatement(
  statement: string
): VagueTermEntry | null {
  for (const entry of VAGUE_TERMS) {
    if (locateAll(statement, entry.term).length > 0) {
      return entry;
    }
  }
  return null;
}
