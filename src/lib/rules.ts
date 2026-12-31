import {
  CATEGORIES,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SINGLE_VALUE_CATEGORIES,
  TEMPLATE_QUESTIONS,
  type CategoryType,
} from "./categories";
import type {
  ModelAnalysisOutputType,
  PointType,
  PriorityType,
  QuestionType,
} from "./schema";
import { detectInternalConflicts } from "./conflicts";
import { findVagueTermInStatement, findVagueTerms } from "./vague";
import {
  enforceQuoteSafety,
  locate,
  normalise,
} from "./verify";

const PRIORITY_RANK: Record<PriorityType, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const MAX_QUESTIONS = 8;

interface WorkingPoint {
  ref: string | null;
  point: PointType;
}

/**
 * Applies PRD Section 10 Rules 1–9 in strict order to convert untrusted
 * model output into verified points and prioritised questions.
 */
export function applyRules(
  requestText: string,
  modelOutput: ModelAnalysisOutputType
): { points: PointType[]; questions: QuestionType[] } {
  const droppedRefs = new Set<string>();
  const kept: WorkingPoint[] = [];

  // Rules 1–4: quote location, number/date check, negation widening, vague statement check
  for (const draft of modelOutput.points) {
    if (draft.status === "missing") {
      kept.push({
        ref: draft.ref,
        point: {
          id: "",
          category: draft.category,
          status: "missing",
          statement: draft.statement.trim(),
          evidence: [],
          origin: "ai",
          edited: false,
        },
      });
      continue;
    }

    // Rule 1: confirmed or unclear point without a locatable quote is dropped
    const rawQuote = draft.quote?.trim() ?? "";
    const span = rawQuote ? locate(requestText, rawQuote) : null;
    if (!span) {
      droppedRefs.add(draft.ref);
      continue;
    }

    const statement = draft.statement.trim();
    const safe = enforceQuoteSafety({
      sourceText: requestText,
      start: span.start,
      end: span.end,
      status: draft.status,
      statement,
      hasVagueTerm: (s) => findVagueTermInStatement(s) !== null,
    });

    kept.push({
      ref: draft.ref,
      point: {
        id: "",
        category: draft.category,
        status: draft.conflict ? "unclear" : safe.status,
        statement,
        evidence: [
          {
            source: "request",
            replyIndex: null,
            quote: safe.quote,
            start: safe.start,
            end: safe.end,
          },
        ],
        origin: "ai",
        edited: false,
        ...(draft.conflict ? { conflict: true } : {}),
      },
    });
  }

  // Rule 5b: deterministic internal conflict detection across the same request
  const internalConflicts = detectInternalConflicts(requestText);
  const conflictQuestions: Array<{
    category: CategoryType;
    text: string;
    reason: string;
    pointRef: string;
  }> = [];

  for (const conflict of internalConflicts) {
    const ref = conflict.id;
    const alreadyFlagged = kept.some(
      (wp) =>
        wp.point.conflict &&
        wp.point.category === conflict.category &&
        wp.point.evidence.some((ev) =>
          conflict.evidence.some(
            (ce) => ev.start < ce.end && ev.end > ce.start
          )
        )
    );
    if (alreadyFlagged) continue;

    kept.push({
      ref,
      point: {
        id: "",
        category: conflict.category,
        status: "unclear",
        statement: conflict.statement,
        evidence: conflict.evidence.map((ev) => ({
          source: "request",
          replyIndex: null,
          quote: ev.quote,
          start: ev.start,
          end: ev.end,
        })),
        origin: "rule",
        edited: false,
        conflict: true,
      },
    });
    conflictQuestions.push({
      category: conflict.category,
      text: conflict.question,
      reason: conflict.reason,
      pointRef: ref,
    });
  }

  // Rule 5: every vague term in the request must be covered by an unclear point
  const vagueHits = findVagueTerms(requestText);
  for (const hit of vagueHits) {
    const covered = kept.some(
      (wp) =>
        wp.point.status === "unclear" &&
        wp.point.evidence.some(
          (ev) =>
            ev.source === "request" &&
            ev.start < hit.end &&
            ev.end > hit.start
        )
    );
    if (!covered) {
      kept.push({
        ref: null,
        point: {
          id: "",
          category: hit.category,
          status: "unclear",
          statement: `Vague term: "${hit.quote}" — needs concrete detail`,
          evidence: [
            {
              source: "request",
              replyIndex: null,
              quote: hit.quote,
              start: hit.start,
              end: hit.end,
            },
          ],
          origin: "rule",
          edited: false,
        },
      });
    }
  }

  // Rule 6: two confirmed points in a single-value category that differ become unclear
  for (const cat of SINGLE_VALUE_CATEGORIES) {
    const confirmedInCat = kept.filter(
      (wp) => wp.point.category === cat && wp.point.status === "confirmed"
    );
    if (confirmedInCat.length > 1) {
      const distinct = new Set(
        confirmedInCat.map((wp) => normalise(wp.point.statement).out.trim())
      );
      if (distinct.size > 1) {
        for (const wp of confirmedInCat) {
          wp.point.status = "unclear";
          wp.point.conflict = true;
        }
      }
    }
  }

  // Remove redundant AI "missing" placeholders if another confirmed/unclear point exists in that category
  const activeCategories = new Set<CategoryType>();
  for (const wp of kept) {
    if (wp.point.status !== "missing") {
      activeCategories.add(wp.point.category);
    }
  }
  const deduped = kept.filter(
    (wp) =>
      wp.point.status !== "missing" || !activeCategories.has(wp.point.category)
  );

  // Rule 7: every category without a point gets a Missing point
  const coveredCategories = new Set(deduped.map((wp) => wp.point.category));
  for (const cat of CATEGORIES) {
    if (!coveredCategories.has(cat)) {
      deduped.push({
        ref: null,
        point: {
          id: "",
          category: cat,
          status: "missing",
          statement: `${CATEGORY_LABELS[cat]} not specified in the request`,
          evidence: [],
          origin: "rule",
          edited: false,
        },
      });
    }
  }

  // Sort points cleanly by canonical category order, then status priority (confirmed -> unclear -> missing)
  const statusOrder = { confirmed: 0, unclear: 1, missing: 2 };
  deduped.sort((a, b) => {
    const catDiff =
      CATEGORY_ORDER[a.point.category] - CATEGORY_ORDER[b.point.category];
    if (catDiff !== 0) return catDiff;
    return statusOrder[a.point.status] - statusOrder[b.point.status];
  });

  // Assign real IDs and build ref -> id map
  const refToId = new Map<string, string>();
  const points: PointType[] = deduped.map((wp, idx) => {
    const id = `p${idx + 1}`;
    wp.point.id = id;
    if (wp.ref) {
      refToId.set(wp.ref, id);
    }
    return wp.point;
  });

  const pointById = new Map(points.map((p) => [p.id, p]));

  // Rule 8: prune question links to dropped points and fill uncovered important gaps
  const workingQuestions: QuestionType[] = [];
  const coveredGapCategories = new Set<CategoryType>();

  for (const q of modelOutput.questions) {
    const validIds = q.pointRefs
      .filter((r) => !droppedRefs.has(r))
      .map((r) => refToId.get(r))
      .filter((id): id is string => !!id);

    // Deduplicate linked IDs
    const uniqueIds = [...new Set(validIds)];
    if (q.pointRefs.length > 0 && uniqueIds.length === 0) {
      // Every point this question referenced was dropped — drop the question too
      continue;
    }

    // Track which non-confirmed categories are already covered
    let coversOpenGap = false;
    for (const pid of uniqueIds) {
      const p = pointById.get(pid);
      if (p && p.status !== "confirmed") {
        coveredGapCategories.add(p.category);
        coversOpenGap = true;
      }
    }

    // Skip questions whose linked points are all already confirmed
    if (uniqueIds.length > 0 && !coversOpenGap) continue;

    workingQuestions.push({
      id: "",
      pointIds: uniqueIds,
      text: q.text.trim(),
      priority: q.priority,
      reason: q.reason.trim(),
    });
  }

  // Always add High-priority questions for detected internal conflicts
  for (const cq of conflictQuestions) {
    const pid = refToId.get(cq.pointRef);
    if (!pid) continue;
    coveredGapCategories.add(cq.category);
    workingQuestions.push({
      id: "",
      pointIds: [pid],
      text: cq.text,
      priority: "high",
      reason: cq.reason,
    });
  }

  // Add template questions for any important uncovered missing or unclear category
  const gapCategories: CategoryType[] = [];
  for (const cat of CATEGORIES) {
    const catPoints = points.filter((p) => p.category === cat);
    const hasOpenGap = catPoints.some((p) => p.status !== "confirmed");
    if (hasOpenGap && !coveredGapCategories.has(cat)) {
      gapCategories.push(cat);
    }
  }

  for (const cat of gapCategories) {
    const tpl = TEMPLATE_QUESTIONS[cat];
    const openPointIds = points
      .filter((p) => p.category === cat && p.status !== "confirmed")
      .map((p) => p.id);

    workingQuestions.push({
      id: "",
      pointIds: openPointIds,
      text: tpl.text,
      priority: tpl.priority,
      reason: tpl.reason,
    });
  }

  // Rule 9: sort questions by priority, then category order; keep at most 8
  const questionCategoryOrder = (q: QuestionType): number => {
    if (q.pointIds.length === 0) return CATEGORIES.length;
    return Math.min(
      ...q.pointIds.map((id) => {
        const p = pointById.get(id);
        return p ? CATEGORY_ORDER[p.category] : CATEGORIES.length;
      })
    );
  };

  workingQuestions.sort((a, b) => {
    const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (prioDiff !== 0) return prioDiff;
    return questionCategoryOrder(a) - questionCategoryOrder(b);
  });

  const questions = workingQuestions.slice(0, MAX_QUESTIONS).map((q, idx) => ({
    ...q,
    id: `q${idx + 1}`,
  }));

  return { points, questions };
}
