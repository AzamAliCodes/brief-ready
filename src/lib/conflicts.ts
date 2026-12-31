import type { CategoryType } from "./categories";
import { locate } from "./verify";

export interface DetectedSpan {
  quote: string;
  start: number;
  end: number;
}

export interface InternalConflict {
  id: string;
  category: CategoryType;
  statement: string;
  question: string;
  reason: string;
  evidence: DetectedSpan[];
}

function findFirstRegex(text: string, pattern: RegExp): DetectedSpan | null {
  const match = pattern.exec(text);
  if (!match || match.index === undefined) return null;
  const quote = match[0].trim();
  if (!quote) return null;
  const located = locate(text, quote);
  if (located) {
    return {
      quote: text.slice(located.start, located.end),
      start: located.start,
      end: located.end,
    };
  }
  return {
    quote,
    start: match.index,
    end: match.index + match[0].length,
  };
}

function findAllUniqueSpans(
  text: string,
  patterns: RegExp[]
): DetectedSpan[] {
  const found: DetectedSpan[] = [];
  for (const re of patterns) {
    const span = findFirstRegex(text, re);
    if (!span) continue;
    const overlaps = found.some((f) => span.start < f.end && span.end > f.start);
    if (!overlaps) found.push(span);
  }
  return found.sort((a, b) => a.start - b.start);
}

/**
 * Deterministically flags high-confidence internal contradictions and scope/timeline
 * tensions inside a single client message (English & Hinglish), attaching exact
 * verbatim source quotes for click-to-highlight verification.
 */
export function detectInternalConflicts(text: string): InternalConflict[] {
  const conflicts: InternalConflict[] = [];

  // 1. Online payment contradiction ("no online payment" vs "pay online / online and cash")
  const negPayment = findFirstRegex(
    text,
    /(?:initially\s+)?no\s+online\s+payments?|online\s+payments?\s+nahi(?:\s+chahiye)?|bina\s+online\s+payments?|no\s+payments?\s+initially/i
  );
  const posPayment = findFirstRegex(
    text,
    /pay\s+online(?:\s+(?:and|aur)\s+cash(?:\s+dono)?)?|online\s+(?:and|aur)\s+cash(?:\s+dono)?|accept\s+online\s+payments?|\b(?:upi|razorpay|stripe)\b/i
  );
  if (negPayment && posPayment) {
    conflicts.push({
      id: "conflict-payment",
      category: "features",
      statement:
        "Conflicting payment requirement: says no online payment, yet also asks for online payments",
      question:
        "For launch, should we disable online payments (cash only) or build online + cash payments now?",
      reason: "Payment gateway choice affects scope, testing, and compliance.",
      evidence: [negPayment, posPayment].sort((a, b) => a.start - b.start),
    });
  }

  // 2. Accounts / signup contradiction ("create accounts" vs "signup nahi chahiye / no signup")
  const negSignup = findFirstRegex(
    text,
    /signup\s+nahi(?:\s+chahiye)?|sign[\s-]?up\s+nahi(?:\s+chahiye)?|bina\s+sign[\s-]?up|no\s+sign[\s-]?up|no\s+accounts?|account\s+nahi(?:\s+chahiye)?/i
  );
  const posSignup = findFirstRegex(
    text,
    /create\s+accounts?|user\s+accounts?|register\s+accounts?|google\s+login|phone\s+otp/i
  );
  if (negSignup && posSignup) {
    conflicts.push({
      id: "conflict-signup",
      category: "features",
      statement:
        "Conflicting auth requirement: requests accounts/login while also rejecting signup",
      question:
        "Should users sign in with Google/phone OTP only (no registration form), or browse as guests without accounts?",
      reason: "Authentication flow shapes database schema, security, and onboarding UX.",
      evidence: [posSignup, negSignup].sort((a, b) => a.start - b.start),
    });
  }

  // 3. Minimal vs colourful/fun design contradiction
  const minimalSpan = findFirstRegex(text, /\bminimal(?:ist)?\b/i);
  const colourfulSpan = findFirstRegex(
    text,
    /\b(?:colourful|colorful|vibrant|flashy|bold)(?:\s+and\s+fun)?\b/i
  );
  if (minimalSpan && colourfulSpan) {
    conflicts.push({
      id: "conflict-design",
      category: "design",
      statement:
        "Conflicting design direction: asks for both minimal and colourful/fun styling",
      question:
        "Should the primary visual style lean clean/minimal or bold/colourful and playful? Share 2 reference links.",
      reason: "Opposing visual directions cause expensive redesign cycles.",
      evidence: [minimalSpan, colourfulSpan].sort((a, b) => a.start - b.start),
    });
  }

  // 4. Missing logo/content/brand assets vs fixed launch date
  const missingAssets = findFirstRegex(
    text,
    /(?:don['’]?t|do\s+not)\s+have\s+(?:any\s+)?(?:logo|content|brand\s+colou?rs?|copy|images)(?:[^.!?\n]{0,45})?|no\s+(?:logo|content|brand\s+colou?rs?)(?:[^.!?\n]{0,30})?|(?:logo|content)\s+nahi\s+hai/i
  );
  const fixedLaunch = findFirstRegex(
    text,
    /launch\s+date\s+can(?:not|['’]t)\s+change|fixed\s+(?:deadline|launch\s+date)|hard\s+deadline|deadline\s+can(?:not|['’]t)\s+move/i
  );
  if (missingAssets && fixedLaunch) {
    conflicts.push({
      id: "conflict-assets-deadline",
      category: "content",
      statement:
        "Conflict between missing brand assets/content and a fixed launch date",
      question:
        "Who will deliver final logo, colours, and copy—and by what date—so the fixed launch deadline isn't blocked?",
      reason: "Missing assets delay design sign-off and compress build/QA time.",
      evidence: [missingAssets, fixedLaunch].sort((a, b) => a.start - b.start),
    });
  }

  // 5. Heavy multi-platform scope vs very short timeline (<= 2 weeks / 2 hafte)
  const tightTimeline = findFirstRegex(
    text,
    /\b(?:in\s+)?(?:1|one|2|two)\s+weeks?\b|\b(?:2|two)\s+hafte\b|\b(?:7|10|14)\s+days?\b/i
  );
  if (tightTimeline) {
    const heavySignals = findAllUniqueSpans(text, [
      /\bandroid\b/i,
      /\b(?:iphone|ios)\b/i,
      /\bwebsite\b/i,
      /\bdashboards?\b/i,
      /\badmin\s+panel\b/i,
      /\bai\s+recommendations?\b/i,
      /\boffline\b/i,
      /\banalytics\b/i,
      /\bpayments?\b/i,
    ]);
    if (heavySignals.length >= 3) {
      const sampleEvidence = [tightTimeline, ...heavySignals.slice(0, 3)].sort(
        (a, b) => a.start - b.start
      );
      conflicts.push({
        id: "conflict-scope-timeline",
        category: "deadline",
        statement: `Scope vs timeline conflict: ${heavySignals.length} major deliverables requested within "${tightTimeline.quote}"`,
        question:
          "Which single MVP flow must ship in this timeline, and which platforms/features (native apps, dashboards, AI, offline) move to Phase 2?",
        reason: "Shipping all requested platforms and features simultaneously isn't realistic inside 2 weeks.",
        evidence: sampleEvidence,
      });
    }
  }

  return conflicts;
}
