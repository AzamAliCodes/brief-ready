import {
  CATEGORIES,
  CATEGORY_LABELS,
  CHECKLIST_CATEGORIES,
  type CategoryType,
} from "./categories";
import type { PointType, ProjectType } from "./schema";
import { statementHasNegation } from "./verify";

export const BRIEF_OVERRIDE_PREFIX = "cat:";
export const CHECKLIST_OVERRIDE_PREFIX = "chk:";

export interface BriefSection {
  category: CategoryType;
  label: string;
  confirmedPoints: PointType[];
  derivedText: string;
  text: string;
  isOverridden: boolean;
}

export interface ChecklistItem {
  pointId: string;
  category: CategoryType;
  derivedText: string;
  text: string;
  isOverridden: boolean;
}

export function briefOverrideKey(category: CategoryType): string {
  return `${BRIEF_OVERRIDE_PREFIX}${category}`;
}

export function checklistOverrideKey(pointId: string): string {
  return `${CHECKLIST_OVERRIDE_PREFIX}${pointId}`;
}

/**
 * Derives the 11-section project brief purely from confirmed points and user overrides.
 */
export function deriveBrief(project: ProjectType): BriefSection[] {
  return CATEGORIES.map((category) => {
    const confirmedPoints = project.points.filter(
      (p) => p.category === category && p.status === "confirmed"
    );
    const derivedText =
      confirmedPoints.length > 0
        ? confirmedPoints.map((p) => p.statement).join("\n")
        : "To be confirmed";

    const key = briefOverrideKey(category);
    const override = project.briefOverrides[key];
    const hasOverride = override !== undefined && override.trim().length > 0;

    return {
      category,
      label: CATEGORY_LABELS[category],
      confirmedPoints,
      derivedText,
      text: hasOverride ? override : derivedText,
      isOverridden: hasOverride,
    };
  });
}

/**
 * Derives the deliverables checklist from confirmed deliverables and features only,
 * excluding negative constraints ("no login needed") that are not buildable items.
 */
export function deriveChecklist(project: ProjectType): ChecklistItem[] {
  return project.points
    .filter(
      (p) =>
        p.status === "confirmed" &&
        CHECKLIST_CATEGORIES.has(p.category) &&
        !statementHasNegation(p.statement)
    )
    .map((p) => {
      const key = checklistOverrideKey(p.id);
      const override = project.briefOverrides[key];
      const hasOverride = override !== undefined && override.trim().length > 0;
      return {
        pointId: p.id,
        category: p.category,
        derivedText: p.statement,
        text: hasOverride ? override : p.statement,
        isOverridden: hasOverride,
      };
    });
}
