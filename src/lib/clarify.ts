import { z } from "zod";
import { Priority, type ProjectType, type QuestionType } from "./schema";

export const CLARIFY_IMPORT_PREFIX = "#import=";
const MAX_QUOTE_PREVIEW = 180;

export const ClarifyQuestionSchema = z.object({
  id: z.string().min(1).max(32),
  text: z.string().min(1).max(400),
  priority: Priority,
  reason: z.string().max(260),
  quote: z.string().max(MAX_QUOTE_PREVIEW).optional(),
});

export const ClarifyPayloadSchema = z.object({
  v: z.literal(1),
  title: z.string().max(120).optional(),
  questions: z.array(ClarifyQuestionSchema).min(1).max(20),
});

export type ClarifyQuestion = z.infer<typeof ClarifyQuestionSchema>;
export type ClarifyPayload = z.infer<typeof ClarifyPayloadSchema>;

export interface ClarifyAnswerInput {
  questionText: string;
  answer: string;
  notSure?: boolean;
}

/** Unicode-safe base64url encoder (works in browser and Node, preserves Devanagari/emoji). */
function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Unicode-safe base64url decoder. Returns null on malformed input. */
function fromBase64Url(encoded: string): string | null {
  try {
    const padded =
      encoded.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (encoded.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Packs ONLY open questions and their short quoted context into a shareable payload.
 * Never includes private brief overrides, internal edits, or the full source message.
 */
export function buildClarifyPayload(project: ProjectType): ClarifyPayload {
  const pointById = new Map(project.points.map((p) => [p.id, p]));
  const goalPoint = project.points.find(
    (p) => p.category === "goal" && p.status === "confirmed"
  );

  const questions: ClarifyQuestion[] = project.questions.map((q: QuestionType) => {
    let quote: string | undefined;
    for (const pid of q.pointIds) {
      const pt = pointById.get(pid);
      const ev = pt?.evidence[0];
      if (ev?.quote) {
        quote = ev.quote.slice(0, MAX_QUOTE_PREVIEW);
        break;
      }
    }
    return {
      id: q.id,
      text: q.text.slice(0, 400),
      priority: q.priority,
      reason: q.reason.slice(0, 260),
      ...(quote ? { quote } : {}),
    };
  });

  const title = goalPoint?.statement.slice(0, 120);
  return {
    v: 1,
    ...(title ? { title } : {}),
    questions,
  };
}

export function encodeClarifyPayload(payload: ClarifyPayload): string {
  return toBase64Url(JSON.stringify(payload));
}

export function decodeClarifyPayload(rawHash: string): ClarifyPayload | null {
  const cleaned = rawHash.replace(/^#/, "").trim();
  if (!cleaned) return null;
  const decoded = fromBase64Url(cleaned);
  if (!decoded) return null;
  try {
    const parsed: unknown = JSON.parse(decoded);
    const validated = ClarifyPayloadSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export function buildClarifyUrl(project: ProjectType, origin: string): string {
  const payload = buildClarifyPayload(project);
  return `${origin}/clarify#${encodeClarifyPayload(payload)}`;
}

/**
 * Formats answered client questions into clean natural prose suitable for
 * BriefReady's /api/reply verification and Before/After diff pipeline.
 */
export function formatClarifyReplyText(answers: ClarifyAnswerInput[]): string {
  const lines: string[] = [];
  for (const item of answers) {
    if (item.notSure) {
      lines.push(`Regarding "${item.questionText}": Not sure yet — to be decided.`);
      continue;
    }
    const trimmed = item.answer.trim();
    if (!trimmed) continue;
    lines.push(`Regarding "${item.questionText}": ${trimmed}`);
  }
  return lines.join("\n\n");
}

export function encodeReplyImportUrl(replyText: string, origin: string): string {
  return `${origin}/review/reply${CLARIFY_IMPORT_PREFIX}${toBase64Url(replyText)}`;
}

export function decodeReplyImportHash(rawHash: string): string | null {
  if (!rawHash.startsWith(CLARIFY_IMPORT_PREFIX)) return null;
  const encoded = rawHash.slice(CLARIFY_IMPORT_PREFIX.length).trim();
  if (!encoded) return null;
  const text = fromBase64Url(encoded);
  if (!text || text.trim().length === 0 || text.length > 8000) return null;
  return text;
}
