import { deriveBrief, deriveChecklist } from "./derive";
import type { ProjectType, QuestionType } from "./schema";

export type ExportFormat = "markdown" | "plain";

export function formatBrief(
  project: ProjectType,
  format: ExportFormat
): string {
  const sections = deriveBrief(project);
  if (format === "markdown") {
    const lines = ["# Project Brief (Draft)", ""];
    for (const s of sections) {
      const editedTag = s.isOverridden ? " *(edited)*" : "";
      lines.push(`## ${s.label}${editedTag}`);
      const bodyLines = s.text.split("\n").map((l) => l.trim()).filter(Boolean);
      if (bodyLines.length > 1) {
        for (const bl of bodyLines) lines.push(`- ${bl}`);
      } else {
        lines.push(s.text);
      }
      lines.push("");
    }
    return lines.join("\n").trim();
  }

  const lines = ["PROJECT BRIEF (DRAFT)", "=====================", ""];
  for (const s of sections) {
    const editedTag = s.isOverridden ? " (edited)" : "";
    lines.push(`${s.label.toUpperCase()}${editedTag}`);
    lines.push(s.text);
    lines.push("");
  }
  return lines.join("\n").trim();
}

export function formatChecklist(
  project: ProjectType,
  format: ExportFormat
): string {
  const items = deriveChecklist(project);
  if (items.length === 0) {
    return format === "markdown"
      ? "# Deliverables Checklist\n\n_No confirmed deliverables or features yet._"
      : "DELIVERABLES CHECKLIST\n\nNo confirmed deliverables or features yet.";
  }

  if (format === "markdown") {
    const lines = ["# Deliverables Checklist (Draft)", ""];
    for (const item of items) {
      const editedTag = item.isOverridden ? " *(edited)*" : "";
      lines.push(`- [ ] ${item.text}${editedTag}`);
    }
    return lines.join("\n");
  }

  const lines = ["DELIVERABLES CHECKLIST (DRAFT)", "==============================", ""];
  for (const item of items) {
    const editedTag = item.isOverridden ? " (edited)" : "";
    lines.push(`[ ] ${item.text}${editedTag}`);
  }
  return lines.join("\n");
}

export function formatQuestions(
  questions: QuestionType[],
  format: ExportFormat
): string {
  if (questions.length === 0) {
    return format === "markdown"
      ? "# Client Questions\n\n_No open questions._"
      : "CLIENT QUESTIONS\n\nNo open questions.";
  }

  if (format === "markdown") {
    const lines = ["# Client Questions (Prioritised)", ""];
    questions.forEach((q, i) => {
      lines.push(
        `${i + 1}. **[${q.priority.toUpperCase()}]** ${q.text}\n   - _Why:_ ${q.reason}`
      );
    });
    return lines.join("\n");
  }

  const lines = ["CLIENT QUESTIONS (PRIORITISED)", "==============================", ""];
  questions.forEach((q, i) => {
    lines.push(`${i + 1}. [${q.priority.toUpperCase()}] ${q.text}`);
    lines.push(`   Why: ${q.reason}`);
  });
  return lines.join("\n");
}

export function formatAll(project: ProjectType, format: ExportFormat): string {
  const sep = format === "markdown" ? "\n\n---\n\n" : "\n\n" + "-".repeat(40) + "\n\n";
  return [
    formatBrief(project, format),
    formatChecklist(project, format),
    formatQuestions(project.questions, format),
  ].join(sep);
}
