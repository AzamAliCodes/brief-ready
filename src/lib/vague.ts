import type { CategoryType } from "./categories";
import { locateAll } from "./verify";

export interface VagueTermEntry {
  term: string;
  category: CategoryType;
}

/**
 * PRD Section 10 vague-term mapping.
 * Ordered longest-first so multi-word phrases (e.g. "user friendly", "similar to")
 * match before shorter overlapping words.
 */
export const VAGUE_TERMS: readonly VagueTermEntry[] = [
  { term: "user friendly", category: "definition_of_done" },
  { term: "user-friendly", category: "definition_of_done" },
  { term: "professional", category: "design" },
  { term: "similar to", category: "features" },
  { term: "attractive", category: "design" },
  { term: "responsive", category: "definition_of_done" },
  { term: "scalable", category: "definition_of_done" },
  { term: "quickly", category: "deadline" },
  { term: "modern", category: "design" },
  { term: "simple", category: "design" },
  { term: "secure", category: "definition_of_done" },
  { term: "a few", category: "features" },
  { term: "clean", category: "design" },
  { term: "basic", category: "features" },
  { term: "nice", category: "design" },
  { term: "soon", category: "deadline" },
  { term: "asap", category: "deadline" },
  { term: "fast", category: "definition_of_done" },
  { term: "some", category: "features" },
  { term: "etc", category: "features" },
];

export interface FoundVagueTerm {
  term: string;
  category: CategoryType;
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
        quote: text.slice(m.start, m.end),
        start: m.start,
        end: m.end,
      });
    }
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
