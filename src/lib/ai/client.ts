import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  ModelAnalysisOutput,
  ModelMultimodalAnalysisOutput,
  ModelReplyOutput,
  type MediaAttachmentType,
  type ModelAnalysisOutputType,
  type ModelMultimodalAnalysisOutputType,
  type ModelReplyOutputType,
  type ProjectType,
} from "../schema";
import {
  ANALYSE_SYSTEM_PROMPT,
  REPLY_SYSTEM_PROMPT,
  buildAnalyseUserPrompt,
  buildMultimodalAnalyseUserPrompt,
  buildReplyUserPrompt,
} from "./prompts";

export const TOTAL_TIMEOUT_MS = 30_000;
const PRIMARY_MODEL_TIMEOUT_MS = 12_000;
const DEFAULT_MODEL = "gemini-3.1-flash-lite";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";

export class ModelTimeoutError extends Error {
  constructor(message = "The analysis timed out after 30 seconds.") {
    super(message);
    this.name = "ModelTimeoutError";
  }
}

export class ModelOutputError extends Error {
  constructor(message = "The AI model returned an unexpected response.") {
    super(message);
    this.name = "ModelOutputError";
  }
}

export type RawGenerateFn = (params: {
  systemPrompt: string;
  userPrompt: string;
  responseJsonSchema: Record<string, unknown>;
  signal: AbortSignal;
  attachments?: MediaAttachmentType[];
}) => Promise<string>;

function sanitizeJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitizeJsonSchema);
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      // Strip length/item bounds from Gemini's constrained-decoding schema to avoid
      // "too many states for serving" errors. Full strict limits are enforced by Zod on parse.
      if (
        k === "$schema" ||
        k === "additionalProperties" ||
        k === "minLength" ||
        k === "maxLength" ||
        k === "minItems" ||
        k === "maxItems"
      ) {
        continue;
      }
      if (k === "anyOf" && Array.isArray(v)) {
        const nonNull = v.filter(
          (item) =>
            !(item && typeof item === "object" && (item as { type?: unknown }).type === "null")
        );
        const hasNull = nonNull.length < v.length;
        if (hasNull && nonNull.length === 1) {
          const inner = sanitizeJsonSchema(nonNull[0]) as Record<string, unknown>;
          return { ...inner, nullable: true };
        }
      }
      out[k] = sanitizeJsonSchema(v);
    }
    return out;
  }
  return node;
}

function toGeminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema);
  return sanitizeJsonSchema(raw) as Record<string, unknown>;
}

const ANALYSIS_JSON_SCHEMA = toGeminiJsonSchema(ModelAnalysisOutput);
const MULTIMODAL_ANALYSIS_JSON_SCHEMA = toGeminiJsonSchema(
  ModelMultimodalAnalysisOutput
);
const REPLY_JSON_SCHEMA = toGeminiJsonSchema(ModelReplyOutput);

let customGenerator: RawGenerateFn | null = null;
let cachedClient: { apiKey: string; ai: GoogleGenAI } | null = null;

function getGenAIClient(apiKey: string): GoogleGenAI {
  if (!cachedClient || cachedClient.apiKey !== apiKey) {
    cachedClient = { apiKey, ai: new GoogleGenAI({ apiKey }) };
  }
  return cachedClient.ai;
}

/**
 * Allows tests to inject a deterministic mock generator without network calls.
 */
export function setCustomGenerator(fn: RawGenerateFn | null): void {
  customGenerator = fn;
}

const defaultGenerate: RawGenerateFn = async ({
  systemPrompt,
  userPrompt,
  responseJsonSchema,
  signal,
  attachments,
}) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!apiKey) {
    throw new ModelOutputError(
      "GEMINI_API_KEY is not configured on the server."
    );
  }
  const primaryModel =
    process.env.GEMINI_MODEL?.trim().replace(/^["']|["']$/g, "") ||
    DEFAULT_MODEL;
  const ai = getGenAIClient(apiKey);

  const invokeModel = (model: string, modelSignal: AbortSignal) => {
    const abortPromise = new Promise<never>((_, reject) => {
      if (modelSignal.aborted) {
        reject(new ModelTimeoutError());
        return;
      }
      modelSignal.addEventListener("abort", () => reject(new ModelTimeoutError()), {
        once: true,
      });
    });

    const contents =
      attachments && attachments.length > 0
        ? [
            {
              role: "user",
              parts: [
                { text: userPrompt },
                ...attachments.map((att) => ({
                  inlineData: {
                    mimeType: att.mimeType,
                    data: att.dataBase64,
                  },
                })),
              ],
            },
          ]
        : userPrompt;

    return Promise.race([
      ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseJsonSchema,
          abortSignal: modelSignal,
        },
      }),
      abortPromise,
    ]);
  };

  let response;
  const canFallback = primaryModel !== FALLBACK_MODEL;
  const primaryController = new AbortController();
  const forwardAbort = () => primaryController.abort();
  signal.addEventListener("abort", forwardAbort, { once: true });
  const primaryTimer = canFallback
    ? setTimeout(() => primaryController.abort(), PRIMARY_MODEL_TIMEOUT_MS)
    : null;

  try {
    response = await invokeModel(primaryModel, primaryController.signal);
  } catch (err) {
    if (signal.aborted) throw new ModelTimeoutError();
    const status = (err as { status?: number })?.status;
    const primaryTimedOut =
      primaryController.signal.aborted || err instanceof ModelTimeoutError;

    // Fallback once on slow/hanging primary model, transient unavailability (503), or retired model (404)
    if (canFallback && (primaryTimedOut || status === 503 || status === 404)) {
      console.warn(
        `[BriefReady] Primary Gemini model ${primaryTimedOut ? "timed out" : `returned ${status}`}; retrying with ${FALLBACK_MODEL}.`
      );
      response = await invokeModel(FALLBACK_MODEL, signal);
    } else if (err instanceof ModelTimeoutError) {
      throw err;
    } else if (status === 401 || status === 403) {
      throw new ModelOutputError(
        "Gemini rejected the configured API key. Check GEMINI_API_KEY in server environment variables."
      );
    } else if (status === 429) {
      throw new ModelOutputError(
        "Gemini API quota exceeded. Wait a moment or try the saved sample demo."
      );
    } else if (status === 404) {
      throw new ModelOutputError(
        `Configured Gemini model "${primaryModel}" is unavailable for this API key.`
      );
    } else {
      throw err;
    }
  } finally {
    if (primaryTimer) clearTimeout(primaryTimer);
    signal.removeEventListener("abort", forwardAbort);
  }

  if (!response.text) {
    throw new ModelOutputError("Model returned empty output.");
  }
  return response.text;
};

async function runWithSchemaRetry<T>(params: {
  systemPrompt: string;
  userPrompt: string;
  responseJsonSchema: Record<string, unknown>;
  schema: z.ZodType<T>;
  timeoutMs?: number;
  attachments?: MediaAttachmentType[];
}): Promise<T> {
  const generate = customGenerator ?? defaultGenerate;
  const timeoutMs = params.timeoutMs ?? TOTAL_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const deadlinePromise = new Promise<never>((_, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => reject(new ModelTimeoutError()),
      { once: true }
    );
  });

  try {
    let lastError: unknown;
    // Initial attempt + 1 retry on invalid JSON or schema mismatch
    for (let attempt = 0; attempt < 2; attempt++) {
      const prompt =
        attempt === 0
          ? params.userPrompt
          : `${params.userPrompt}\n\nYour previous reply did not match the required JSON schema. Return ONLY valid JSON matching the schema with no extra prose.`;

      const rawText = await Promise.race([
        generate({
          systemPrompt: params.systemPrompt,
          userPrompt: prompt,
          responseJsonSchema: params.responseJsonSchema,
          signal: controller.signal,
          ...(params.attachments?.length ? { attachments: params.attachments } : {}),
        }),
        deadlinePromise,
      ]);

      try {
        const parsed: unknown = JSON.parse(rawText);
        const validated = params.schema.safeParse(parsed);
        if (validated.success) {
          return validated.data;
        }
        lastError = validated.error;
      } catch (err) {
        lastError = err;
      }
    }

    throw new ModelOutputError(
      lastError instanceof Error
        ? "Model output failed schema validation twice."
        : "Invalid model output."
    );
  } catch (err) {
    if (err instanceof ModelTimeoutError) throw err;
    if (controller.signal.aborted) throw new ModelTimeoutError();
    if (err instanceof ModelOutputError) throw err;
    // Log error category only — never log request text, reply text, or credentials.
    console.warn(
      "[BriefReady] Gemini request failed:",
      err instanceof Error ? err.name : "UnknownError"
    );
    throw new ModelOutputError("Failed to get a valid response from Gemini.");
  } finally {
    clearTimeout(timer);
  }
}

export async function generateAnalysis(
  requestText: string,
  timeoutMs?: number
): Promise<ModelAnalysisOutputType> {
  return runWithSchemaRetry({
    systemPrompt: ANALYSE_SYSTEM_PROMPT,
    userPrompt: buildAnalyseUserPrompt(requestText),
    responseJsonSchema: ANALYSIS_JSON_SCHEMA,
    schema: ModelAnalysisOutput,
    timeoutMs,
  });
}

export async function generateMultimodalAnalysis(
  requestText: string,
  attachments: MediaAttachmentType[],
  timeoutMs?: number
): Promise<ModelMultimodalAnalysisOutputType> {
  return runWithSchemaRetry({
    systemPrompt: ANALYSE_SYSTEM_PROMPT,
    userPrompt: buildMultimodalAnalyseUserPrompt(
      requestText,
      attachments.map((a) => a.name)
    ),
    responseJsonSchema: MULTIMODAL_ANALYSIS_JSON_SCHEMA,
    schema: ModelMultimodalAnalysisOutput,
    timeoutMs,
    attachments,
  });
}

export async function generateReplyUpdates(
  project: ProjectType,
  replyText: string,
  timeoutMs?: number
): Promise<ModelReplyOutputType> {
  return runWithSchemaRetry({
    systemPrompt: REPLY_SYSTEM_PROMPT,
    userPrompt: buildReplyUserPrompt(project, replyText),
    responseJsonSchema: REPLY_JSON_SCHEMA,
    schema: ModelReplyOutput,
    timeoutMs,
  });
}
