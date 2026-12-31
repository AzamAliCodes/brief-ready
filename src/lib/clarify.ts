import { z } from "zod";
import { Priority, type ProjectType, type QuestionType } from "./schema";

export const CLARIFY_IMPORT_PREFIX = "#import=";
const COMPRESSED_PREFIX = "z.";
const MAX_QUOTE_PREVIEW = 180;

const PRIORITY_TO_CODE: Record<ClarifyQuestion["priority"], string> = {
  high: "h",
  medium: "m",
  low: "l",
};
const CODE_TO_PRIORITY: Record<string, ClarifyQuestion["priority"]> = {
  h: "high",
  m: "medium",
  l: "low",
};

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

/** Unicode-safe base64url encoder for arbitrary bytes. */
function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Unicode-safe base64url decoder returning raw bytes, or null on malformed input. */
function base64UrlToBytes(encoded: string): Uint8Array | null {
  try {
    const padded =
      encoded.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (encoded.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/** Unicode-safe base64url encoder (works in browser and Node, preserves Devanagari/emoji). */
function toBase64Url(input: string): string {
  return bytesToBase64Url(new TextEncoder().encode(input));
}

/** Unicode-safe base64url decoder. Returns null on malformed input. */
function fromBase64Url(encoded: string): string | null {
  const bytes = base64UrlToBytes(encoded);
  if (!bytes) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

async function pipeStreamBytes(
  stream: TransformStream<Uint8Array, Uint8Array>,
  input: Uint8Array
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];

  const readAll = (async () => {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
  })();

  await writer.write(input);
  await writer.close();
  await readAll;

  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function deflateRaw(input: string): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const cs = new CompressionStream("deflate-raw") as unknown as TransformStream<
      Uint8Array,
      Uint8Array
    >;
    const compressed = await pipeStreamBytes(cs, new TextEncoder().encode(input));
    return bytesToBase64Url(compressed);
  } catch {
    return null;
  }
}

async function inflateRaw(encoded: string): Promise<string | null> {
  if (typeof DecompressionStream === "undefined") return null;
  const bytes = base64UrlToBytes(encoded);
  if (!bytes) return null;
  try {
    const ds = new DecompressionStream("deflate-raw") as unknown as TransformStream<
      Uint8Array,
      Uint8Array
    >;
    const decompressed = await pipeStreamBytes(ds, bytes);
    return new TextDecoder("utf-8", { fatal: true }).decode(decompressed);
  } catch {
    return null;
  }
}

/** Packs payload into a minimal tuple format before deflate compression. */
function toCompactTuple(payload: ClarifyPayload): unknown {
  return [
    payload.title ?? "",
    payload.questions.map((q) => [
      q.id,
      q.text,
      PRIORITY_TO_CODE[q.priority],
      q.reason,
      q.quote ?? "",
    ]),
  ];
}

function fromCompactTuple(raw: unknown): ClarifyPayload | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const [title, rows] = raw;
  if (typeof title !== "string" || !Array.isArray(rows)) return null;
  const questions = rows.map((row) => {
    if (!Array.isArray(row) || row.length < 4) return null;
    const [id, text, pCode, reason, quote] = row;
    const priority = CODE_TO_PRIORITY[String(pCode)];
    if (!priority) return null;
    return {
      id,
      text,
      priority,
      reason,
      ...(typeof quote === "string" && quote.length > 0 ? { quote } : {}),
    };
  });
  if (questions.some((q) => q === null)) return null;
  const validated = ClarifyPayloadSchema.safeParse({
    v: 1,
    ...(title.length > 0 ? { title } : {}),
    questions,
  });
  return validated.success ? validated.data : null;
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

/** Builds a compact deflate-raw compressed clarification link (falls back cleanly if unavailable). */
export async function buildClarifyUrlCompressed(
  project: ProjectType,
  origin: string
): Promise<string> {
  const payload = buildClarifyPayload(project);
  const compactJson = JSON.stringify(toCompactTuple(payload));
  const compressed = await deflateRaw(compactJson);
  if (!compressed) {
    return `${origin}/clarify#${encodeClarifyPayload(payload)}`;
  }
  const compressedUrl = `${origin}/clarify#${COMPRESSED_PREFIX}${compressed}`;
  const plainUrl = `${origin}/clarify#${encodeClarifyPayload(payload)}`;
  return compressedUrl.length < plainUrl.length ? compressedUrl : plainUrl;
}

/** Decodes both compact compressed (`z.<...>`) and legacy uncompressed clarification hashes. */
export async function decodeClarifyPayloadAsync(
  rawHash: string
): Promise<ClarifyPayload | null> {
  const cleaned = rawHash.replace(/^#/, "").trim();
  if (!cleaned) return null;
  if (!cleaned.startsWith(COMPRESSED_PREFIX)) {
    return decodeClarifyPayload(cleaned);
  }
  const inflated = await inflateRaw(cleaned.slice(COMPRESSED_PREFIX.length));
  if (!inflated) return null;
  try {
    const parsed: unknown = JSON.parse(inflated);
    return fromCompactTuple(parsed);
  } catch {
    return null;
  }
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

/** Encodes a shorter compressed reply-import URL hash (falls back to plain base64url). */
export async function encodeReplyImportUrlCompressed(
  replyText: string,
  origin: string
): Promise<string> {
  const plain = encodeReplyImportUrl(replyText, origin);
  const compressed = await deflateRaw(replyText);
  if (!compressed) return plain;
  const shorter = `${origin}/review/reply${CLARIFY_IMPORT_PREFIX}${COMPRESSED_PREFIX}${compressed}`;
  return shorter.length < plain.length ? shorter : plain;
}

export function decodeReplyImportHash(rawHash: string): string | null {
  if (!rawHash.startsWith(CLARIFY_IMPORT_PREFIX)) return null;
  const encoded = rawHash.slice(CLARIFY_IMPORT_PREFIX.length).trim();
  if (!encoded || encoded.startsWith(COMPRESSED_PREFIX)) return null;
  const text = fromBase64Url(encoded);
  if (!text || text.trim().length === 0 || text.length > 8000) return null;
  return text;
}

/** Decodes both compressed (`#import=z.<...>`) and legacy uncompressed reply-import hashes. */
export async function decodeReplyImportHashAsync(
  rawHash: string
): Promise<string | null> {
  if (!rawHash.startsWith(CLARIFY_IMPORT_PREFIX)) return null;
  const encoded = rawHash.slice(CLARIFY_IMPORT_PREFIX.length).trim();
  if (!encoded) return null;
  if (!encoded.startsWith(COMPRESSED_PREFIX)) {
    return decodeReplyImportHash(rawHash);
  }
  const text = await inflateRaw(encoded.slice(COMPRESSED_PREFIX.length));
  if (!text || text.trim().length === 0 || text.length > 8000) return null;
  return text;
}
