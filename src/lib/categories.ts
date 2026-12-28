import type { z } from "zod";
import type { Category } from "./schema";

export const CATEGORIES = [
  "goal",
  "deliverables",
  "pages",
  "features",
  "design",
  "content",
  "deadline",
  "budget",
  "responsibilities",
  "platform",
  "definition_of_done",
] as const;

export type CategoryType = z.infer<typeof Category>;

export const CATEGORY_LABELS: Record<CategoryType, string> = {
  goal: "Goal",
  deliverables: "Deliverables",
  pages: "Pages",
  features: "Features",
  design: "Design",
  content: "Content",
  deadline: "Deadline",
  budget: "Budget",
  responsibilities: "Responsibilities",
  platform: "Platform",
  definition_of_done: "Definition of done",
};

export const CATEGORY_ORDER: Record<CategoryType, number> = {
  goal: 0,
  deliverables: 1,
  pages: 2,
  features: 3,
  design: 4,
  content: 5,
  deadline: 6,
  budget: 7,
  responsibilities: 8,
  platform: 9,
  definition_of_done: 10,
};

export const SINGLE_VALUE_CATEGORIES: ReadonlySet<CategoryType> = new Set([
  "deadline",
  "budget",
]);

export const CHECKLIST_CATEGORIES: ReadonlySet<CategoryType> = new Set([
  "deliverables",
  "features",
]);

export interface TemplateQuestion {
  text: string;
  priority: "high" | "medium" | "low";
  reason: string;
}

export const TEMPLATE_QUESTIONS: Record<CategoryType, TemplateQuestion> = {
  pages: {
    text: "Which exact pages or screens do you need in scope?",
    priority: "high",
    reason: "Page count shapes layout, build, and QA effort.",
  },
  features: {
    text: "Which specific features must be included, and what is out of scope?",
    priority: "high",
    reason: "Vague feature expectations are the top cause of rework.",
  },
  deadline: {
    text: "What is the target launch date or hard deadline?",
    priority: "high",
    reason: "Schedule drives phasing, staffing, and what ships first.",
  },
  content: {
    text: "Who will provide the final copy, images, and brand assets, and by when?",
    priority: "high",
    reason: "Waiting on content blocks design and stalls launch.",
  },
  definition_of_done: {
    text: "How will we measure and sign off that this project is complete?",
    priority: "high",
    reason: "Without clear acceptance criteria, revisions stay open-ended.",
  },
  budget: {
    text: "Do you have a fixed budget or target range for this project?",
    priority: "medium",
    reason: "Budget alignment keeps the proposed scope realistic.",
  },
  deliverables: {
    text: "What exact deliverables do you expect at handoff (design files, code, docs)?",
    priority: "medium",
    reason: "Clear handoff items prevent late surprises at delivery.",
  },
  design: {
    text: "Do you have brand guidelines or reference examples for the look and feel?",
    priority: "medium",
    reason: "Visual taste words like 'modern' mean different things to everyone.",
  },
  responsibilities: {
    text: "Who handles approvals, hosting setup, domain access, and post-launch updates?",
    priority: "medium",
    reason: "Unclear ownership creates delays between client and builder.",
  },
  platform: {
    text: "Should this target web, mobile, or a specific CMS/platform stack?",
    priority: "medium",
    reason: "Platform choice determines hosting, cost, and architecture.",
  },
  goal: {
    text: "What is the primary outcome or problem this project should solve?",
    priority: "low",
    reason: "Knowing the goal helps resolve trade-offs during the build.",
  },
};
