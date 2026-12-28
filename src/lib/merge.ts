import { CATEGORIES, CATEGORY_ORDER, TEMPLATE_QUESTIONS } from "./categories";
import type {
  ChangeRecordType,
  ModelReplyOutputType,
  PointType,
  PriorityType,
  ProjectType,
  QuestionType,
} from "./schema";
import { findVagueTermInStatement } from "./vague";
import { enforceQuoteSafety, locate, normalise } from "./verify";

const PRIORITY_RANK: Record<PriorityType, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const MAX_QUESTIONS = 8;

function nextId(existingIds: Iterable<string>, prefix: string): string {
  let max = 0;
  for (const id of existingIds) {
    if (id.startsWith(prefix)) {
      const n = Number.parseInt(id.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `${prefix}${max + 1}`;
}

/**
 * Merges a verified client reply into an existing project following PRD Section 12.
 */
export function mergeReply(
  project: ProjectType,
  replyText: string,
  modelOutput: ModelReplyOutputType
): {
  points: PointType[];
  questions: QuestionType[];
  changes: ChangeRecordType[];
} {
  const replyIndex = project.replies.length;
  const points: PointType[] = project.points.map((p) => ({
    ...p,
    evidence: p.evidence.map((e) => ({ ...e })),
  }));
  const changes: ChangeRecordType[] = [];
  const usedIds = new Set(points.map((p) => p.id));

  for (const upd of modelOutput.updates) {
    // Step 2: verify quote strictly against the reply text
    const span = locate(replyText, upd.quote);
    if (!span) continue;

    const statement = upd.statement.trim();
    const safe = enforceQuoteSafety({
      sourceText: replyText,
      start: span.start,
      end: span.end,
      status: upd.status,
      statement,
      hasVagueTerm: (s) => findVagueTermInStatement(s) !== null,
    });
    const { status, start, end, quote } = safe;

    const replyEvidence = {
      source: "reply" as const,
      replyIndex,
      quote,
      start,
      end,
    };

    const targetIndex = upd.targetPointId
      ? points.findIndex((p) => p.id === upd.targetPointId)
      : -1;

    if (targetIndex >= 0) {
      const target = points[targetIndex]!;
      const beforeSnapshot: PointType = {
        ...target,
        evidence: target.evidence.map((e) => ({ ...e })),
      };

      const isConflict =
        Boolean(upd.conflict) ||
        (target.status === "confirmed" &&
          (status === "unclear" ||
            normalise(target.statement).out.trim() !==
              normalise(statement).out.trim()));

      let proposed: PointType;

      if (target.status === "missing" || target.status === "unclear") {
        // Step 3: missing or unclear target with a clear answer becomes confirmed
        proposed = {
          ...target,
          status,
          statement,
          evidence: [...target.evidence, replyEvidence],
          origin: target.origin === "user" ? "user" : "ai",
          edited: target.edited,
        };
      } else if (isConflict) {
        // Step 4: confirmed target with conflicting answer becomes unclear and keeps BOTH quotes
        proposed = {
          ...target,
          status: "unclear",
          statement: `${target.statement} (conflict with reply: ${statement})`.slice(
            0,
            300
          ),
          evidence: [...target.evidence, replyEvidence],
          origin: target.origin === "user" ? "user" : "ai",
          edited: target.edited,
        };
      } else {
        // Reinforces already-confirmed point: keep confirmed and append supporting evidence
        proposed = {
          ...target,
          evidence: [...target.evidence, replyEvidence],
        };
      }

      if (target.edited) {
        // Step 5: never overwrite user-edited targets; surface for explicit Accept/Reject
        changes.push({
          pointId: target.id,
          before: beforeSnapshot,
          after: proposed,
          needsAccept: true,
        });
      } else {
        points[targetIndex] = proposed;
        changes.push({
          pointId: target.id,
          before: beforeSnapshot,
          after: proposed,
          needsAccept: false,
        });
      }
    } else {
      // Step 6: new information becomes a new point
      // If there is a rule-only Missing placeholder for this category, replace it cleanly
      const placeholderIdx = points.findIndex(
        (p) =>
          p.category === upd.category &&
          p.status === "missing" &&
          p.origin === "rule" &&
          !p.edited
      );

      if (placeholderIdx >= 0) {
        const placeholder = points[placeholderIdx]!;
        const afterPoint: PointType = {
          ...placeholder,
          status,
          statement,
          evidence: [replyEvidence],
          origin: "ai",
          edited: false,
        };
        points[placeholderIdx] = afterPoint;
        changes.push({
          pointId: afterPoint.id,
          before: placeholder,
          after: afterPoint,
          needsAccept: false,
        });
      } else {
        const newId = nextId(usedIds, "p");
        usedIds.add(newId);
        const newPoint: PointType = {
          id: newId,
          category: upd.category,
          status,
          statement,
          evidence: [replyEvidence],
          origin: "ai",
          edited: false,
        };
        points.push(newPoint);
        changes.push({
          pointId: newPoint.id,
          before: null,
          after: newPoint,
          needsAccept: false,
        });
      }
    }
  }

  // Sort points consistently by canonical category order
  const statusOrder = { confirmed: 0, unclear: 1, missing: 2 };
  points.sort((a, b) => {
    const catDiff = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
    if (catDiff !== 0) return catDiff;
    return statusOrder[a.status] - statusOrder[b.status];
  });

  const pointById = new Map(points.map((p) => [p.id, p]));

  // Step 7: remove questions whose linked points are all resolved (confirmed)
  const keptQuestions: QuestionType[] = [];
  for (const q of project.questions) {
    if (q.pointIds.length === 0) {
      keptQuestions.push(q);
      continue;
    }
    const stillOpen = q.pointIds.some((id) => {
      const p = pointById.get(id);
      return p ? p.status !== "confirmed" : false;
    });
    if (stillOpen) {
      keptQuestions.push(q);
    }
  }

  // Add any valid new questions returned by the model for still-open points
  const existingQTexts = new Set(
    keptQuestions.map((q) => normalise(q.text).out.trim())
  );
  const usedQIds = new Set(keptQuestions.map((q) => q.id));

  for (const nq of modelOutput.newQuestions ?? []) {
    const normText = normalise(nq.text).out.trim();
    if (existingQTexts.has(normText)) continue;
    const validIds = nq.pointRefs.filter((id) => {
      const p = pointById.get(id);
      return p && p.status !== "confirmed";
    });
    if (nq.pointRefs.length > 0 && validIds.length === 0) continue;

    const qId = nextId(usedQIds, "q");
    usedQIds.add(qId);
    existingQTexts.add(normText);
    keptQuestions.push({
      id: qId,
      pointIds: validIds,
      text: nq.text.trim(),
      priority: nq.priority,
      reason: nq.reason.trim(),
    });
  }

  // Fill template question for any newly-conflicted category left without a question
  const coveredCats = new Set<string>();
  for (const q of keptQuestions) {
    for (const id of q.pointIds) {
      const p = pointById.get(id);
      if (p) coveredCats.add(p.category);
    }
  }
  for (const ch of changes) {
    if (ch.after.status === "unclear" && !coveredCats.has(ch.after.category)) {
      const tpl = TEMPLATE_QUESTIONS[ch.after.category];
      const normText = normalise(tpl.text).out.trim();
      if (!existingQTexts.has(normText)) {
        const qId = nextId(usedQIds, "q");
        usedQIds.add(qId);
        existingQTexts.add(normText);
        keptQuestions.push({
          id: qId,
          pointIds: [ch.after.id],
          text: tpl.text,
          priority: "high",
          reason: "Client reply conflicted with or left this point unclear.",
        });
        coveredCats.add(ch.after.category);
      }
    }
  }

  const questionCategoryOrder = (q: QuestionType): number => {
    if (q.pointIds.length === 0) return CATEGORIES.length;
    return Math.min(
      ...q.pointIds.map((id) => {
        const p = pointById.get(id);
        return p ? CATEGORY_ORDER[p.category] : CATEGORIES.length;
      })
    );
  };

  keptQuestions.sort((a, b) => {
    const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (prioDiff !== 0) return prioDiff;
    return questionCategoryOrder(a) - questionCategoryOrder(b);
  });

  return {
    points,
    questions: keptQuestions.slice(0, MAX_QUESTIONS),
    changes,
  };
}

export function applyAcceptedChange(
  points: PointType[],
  change: ChangeRecordType
): PointType[] {
  const exists = points.some((p) => p.id === change.pointId);
  if (!exists) return [...points, { ...change.after, edited: true }];
  return points.map((p) =>
    p.id === change.pointId ? { ...change.after, edited: true } : p
  );
}
