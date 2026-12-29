export interface LocatedSpan {
  start: number;
  end: number;
}

export const isWord = (c?: string): boolean =>
  !!c && /[\p{L}\p{N}\p{M}]/u.test(c);

export function normalise(s: string): { out: string; map: number[] } {
  let out = "";
  const map: number[] = [];

  for (let i = 0; i < s.length; i++) {
    let c = s[i] ?? "";
    if (/\s/.test(c)) {
      if (out.endsWith(" ")) continue;
      c = " ";
    } else if (c === "‘" || c === "’" || c === "ʼ") {
      c = "'";
    } else if (c === "“" || c === "”") {
      c = '"';
    }
    const low = c.toLowerCase();
    // Preserve 1:1 map entries even for multi-char Unicode lowercase expansions
    if (low.length === 1) {
      out += low;
      map.push(i);
    } else {
      for (let j = 0; j < low.length; j++) {
        out += low[j];
        map.push(i);
      }
    }
  }

  return { out, map };
}

export function locate(source: string, quote: string): LocatedSpan | null {
  const s = normalise(source);
  const q = normalise(quote).out.trim();
  if (!q) return null;

  for (let at = s.out.indexOf(q); at >= 0; at = s.out.indexOf(q, at + 1)) {
    const cutStart = isWord(q[0]) && isWord(s.out[at - 1]);
    const cutEnd = isWord(q[q.length - 1]) && isWord(s.out[at + q.length]);
    if (!cutStart && !cutEnd) {
      const start = s.map[at];
      const endChar = s.map[at + q.length - 1];
      if (start !== undefined && endChar !== undefined) {
        return { start, end: endChar + 1 };
      }
    }
  }

  return null;
}

export function locateAll(source: string, quote: string): LocatedSpan[] {
  const s = normalise(source);
  const q = normalise(quote).out.trim();
  if (!q) return [];

  const spans: LocatedSpan[] = [];
  for (let at = s.out.indexOf(q); at >= 0; at = s.out.indexOf(q, at + 1)) {
    const cutStart = isWord(q[0]) && isWord(s.out[at - 1]);
    const cutEnd = isWord(q[q.length - 1]) && isWord(s.out[at + q.length]);
    if (!cutStart && !cutEnd) {
      const start = s.map[at];
      const endChar = s.map[at + q.length - 1];
      if (start !== undefined && endChar !== undefined) {
        spans.push({ start, end: endChar + 1 });
      }
    }
  }

  return spans;
}

const MONTH_PATTERN =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi;
const NUMBER_PATTERN = /\d+(?:[.,:/-]\d+)*/g;
const QUARTER_PATTERN = /\bq[1-4]\b/gi;

/**
 * Extracts numeric tokens, dates, and months from text for Rule 2 verification.
 */
export function extractNumbersAndDates(text: string): string[] {
  const n = normalise(text).out;
  const tokens = new Set<string>();

  for (const m of n.matchAll(NUMBER_PATTERN)) {
    tokens.add(m[0].replace(/,/g, ""));
  }
  for (const m of n.matchAll(MONTH_PATTERN)) {
    tokens.add(m[0].slice(0, 3));
  }
  for (const m of n.matchAll(QUARTER_PATTERN)) {
    tokens.add(m[0]);
  }

  return [...tokens];
}

export function hasUnsupportedNumberOrDate(
  statement: string,
  quote: string
): boolean {
  const stmtTokens = extractNumbersAndDates(statement);
  if (stmtTokens.length === 0) return false;

  const quoteNorm = normalise(quote).out.replace(/,/g, "");
  const quoteTokens = new Set(extractNumbersAndDates(quote));

  for (const tok of stmtTokens) {
    if (quoteTokens.has(tok)) continue;
    // Allow month prefix match or raw numeric containment in normalised quote
    if (quoteNorm.includes(tok)) continue;
    return true;
  }

  return false;
}

const NEGATION_RE =
  /(?:^|[^\p{L}\p{N}\p{M}])(no\s+need\s+(?:for|to)|do\s+not|does\s+not|did\s+not|will\s+not|can\s+not|don't|doesn't|didn't|won't|can't|cannot|without|never|avoid|exclude|excluding|nahi\s+chahiye|nhi\s+chahiye|nahi\s+hona|nhi\s+hona|zaroorat\s+nahi|zarurat\s+nahi|need\s+nahi|need\s+nhi|mat\s+dalna|mat\s+rakhna|mat\s+lagana|mat\s+banana|mat\s+add|bina|nahi|nhi|mat|not|no|नहीं\s+चाहिए|जरूरत\s+नहीं|नहीं|बिना|मत)(?=$|[^\p{L}\p{N}\p{M}])/giu;

const TRAILING_NEGATION_RE =
  /(?:^|[^\p{L}\p{N}\p{M}])(nahi\s+chahiye|nhi\s+chahiye|nahi\s+hona|nhi\s+hona|ki\s+zaroorat\s+nahi|ki\s+zarurat\s+nahi|zaroorat\s+nahi|zarurat\s+nahi|ki\s+need\s+nahi|ki\s+need\s+nhi|need\s+nahi|need\s+nhi|mat\s+dalna|mat\s+rakhna|mat\s+lagana|mat\s+banana|mat\s+add|not\s+needed|not\s+required|नहीं\s+चाहिए|जरूरत\s+नहीं)(?=$|[^\p{L}\p{N}\p{M}])/giu;

export function statementHasNegation(statement: string): boolean {
  const s = normalise(statement).out;
  NEGATION_RE.lastIndex = 0;
  return (
    NEGATION_RE.test(s) ||
    /\b(?:excluded|omit|omitted|skip|skipped|out\s+of\s+scope|none|no\s+\w+)\b/i.test(
      s
    )
  );
}

/**
 * Rule 3: Checks the window immediately preceding a quote (within the same clause)
 * for negation markers. Returns the exact start offset of the negation word if found.
 */
export function findPrecedingNegation(
  source: string,
  quoteStart: number
): LocatedSpan | null {
  if (quoteStart <= 0) return null;

  const windowLength = Math.min(quoteStart, 45);
  const rawWindow = source.slice(quoteStart - windowLength, quoteStart);

  // Stop at sentence/clause boundaries so a negation from a previous sentence doesn't leak
  const boundaryIdx = Math.max(
    rawWindow.lastIndexOf("."),
    rawWindow.lastIndexOf("!"),
    rawWindow.lastIndexOf("?"),
    rawWindow.lastIndexOf(";"),
    rawWindow.lastIndexOf("\n")
  );

  const clauseOffset = boundaryIdx >= 0 ? boundaryIdx + 1 : 0;
  const clauseWindow = rawWindow.slice(clauseOffset);
  const clauseAbsoluteStart = quoteStart - windowLength + clauseOffset;

  // Limit to the 5 words right before the quote
  const words = [...clauseWindow.matchAll(/[\p{L}\p{N}\p{M}'’]+/gu)];
  const recentStart =
    words.length > 5 ? (words[words.length - 5]?.index ?? 0) : 0;
  const checkSlice = clauseWindow.slice(recentStart);
  const checkNormalised = checkSlice.replace(/[‘’ʼ]/g, "'");

  NEGATION_RE.lastIndex = 0;
  let lastMatch: { index: number; word: string } | null = null;
  for (const m of checkNormalised.matchAll(NEGATION_RE)) {
    const word = m[1];
    if (!word || m.index === undefined) continue;
    const wordIdx = m[0].indexOf(word);
    lastMatch = { index: m.index + wordIdx, word };
  }

  if (!lastMatch) return null;

  const negStart = clauseAbsoluteStart + recentStart + lastMatch.index;
  const negEnd = negStart + lastMatch.word.length;
  return { start: negStart, end: negEnd };
}

/**
 * Rule 3 (Hinglish & post-clause negation): Checks up to 5 words immediately
 * after a quote within the same clause (stops at commas and sentence breaks)
 * for trailing negations like "login nahi chahiye" or "payment mat dalna".
 */
export function findTrailingNegation(
  source: string,
  quoteEnd: number
): LocatedSpan | null {
  if (quoteEnd >= source.length) return null;

  const rawWindow = source.slice(quoteEnd, Math.min(source.length, quoteEnd + 45));

  // Stop at sentence/clause boundaries including comma so negation never bleeds backwards
  let boundaryIdx = rawWindow.length;
  for (const sep of [".", "!", "?", ";", "\n", ","]) {
    const idx = rawWindow.indexOf(sep);
    if (idx >= 0 && idx < boundaryIdx) boundaryIdx = idx;
  }

  const clauseWindow = rawWindow.slice(0, boundaryIdx);
  if (!clauseWindow.trim()) return null;

  // Limit to the first 5 words right after the quote
  const words = [...clauseWindow.matchAll(/[\p{L}\p{N}\p{M}'’]+/gu)];
  const recentEnd =
    words.length > 5
      ? (words[4]?.index ?? clauseWindow.length) + (words[4]?.[0].length ?? 0)
      : clauseWindow.length;
  const checkSlice = clauseWindow.slice(0, recentEnd);
  const checkNormalised = checkSlice.replace(/[‘’ʼ]/g, "'");

  TRAILING_NEGATION_RE.lastIndex = 0;
  const m = TRAILING_NEGATION_RE.exec(checkNormalised);
  if (!m || !m[1] || m.index === undefined) return null;

  const word = m[1];
  const wordIdx = m[0].indexOf(word);
  const negStart = quoteEnd + m.index + wordIdx;
  const negEnd = negStart + word.length;
  return { start: negStart, end: negEnd };
}

export interface SafePointCheck {
  status: "confirmed" | "unclear";
  start: number;
  end: number;
  quote: string;
}

/**
 * Shared safety rules (Rules 2, 3, and 4) applied to both initial request analysis
 * and client reply updates so quote-vs-statement invariants never drift.
 */
export function enforceQuoteSafety(params: {
  sourceText: string;
  start: number;
  end: number;
  status: "confirmed" | "unclear";
  statement: string;
  hasVagueTerm: (statement: string) => boolean;
}): SafePointCheck {
  let { status, start, end } = params;
  const { sourceText, statement, hasVagueTerm } = params;
  let quote = sourceText.slice(start, end);

  // Rule 2: confirmed statement with number or date absent from quote becomes unclear
  if (status === "confirmed" && hasUnsupportedNumberOrDate(statement, quote)) {
    status = "unclear";
  }

  // Rule 3: negation before quote, right after quote (Hinglish), OR inside quote missing from statement -> unclear
  if (!statementHasNegation(statement)) {
    const prevNeg = findPrecedingNegation(sourceText, start);
    if (prevNeg) {
      status = "unclear";
      start = prevNeg.start;
      quote = sourceText.slice(start, end);
    } else {
      const nextNeg = findTrailingNegation(sourceText, end);
      if (nextNeg) {
        status = "unclear";
        end = nextNeg.end;
        quote = sourceText.slice(start, end);
      } else if (statementHasNegation(quote)) {
        status = "unclear";
      }
    }
  }

  // Rule 4: statement containing a vague term is unclear
  if (status === "confirmed" && hasVagueTerm(statement)) {
    status = "unclear";
  }

  return { status, start, end, quote };
}
