import { NextResponse } from "next/server";
import {
  ModelOutputError,
  ModelTimeoutError,
  generateAnalysis,
  generateMultimodalAnalysis,
} from "@/lib/ai/client";
import { apiError, readJsonBodyWithLimit } from "@/lib/api-helpers";
import { MAX_ANALYSE_BODY_BYTES, isTextBasedMime } from "@/lib/media";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";
import { applyRules } from "@/lib/rules";
import { AnalyseRequest } from "@/lib/schema";

export const runtime = "nodejs";
export const maxDuration = 35;

export async function POST(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`analyse:${ip}`);
  if (!limit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      "Too many requests. Please wait a minute and try again."
    );
  }

  const body = await readJsonBodyWithLimit(request, MAX_ANALYSE_BODY_BYTES);
  if (!body.ok) return body.response;

  const parsed = AnalyseRequest.safeParse(body.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid request input.";
    return apiError(400, "INVALID_INPUT", firstIssue);
  }

  const textFiles: string[] = [];
  const binaryAttachments = [];

  for (const att of parsed.data.attachments) {
    if (isTextBasedMime(att.mimeType)) {
      const decoded = Buffer.from(att.dataBase64, "base64")
        .toString("utf-8")
        .trim();
      if (decoded) {
        textFiles.push(`[From ${att.name}]:\n${decoded.slice(0, 6000)}`);
      }
    } else {
      binaryAttachments.push(att);
    }
  }

  const combinedTextInput = [parsed.data.text.trim(), ...textFiles]
    .filter(Boolean)
    .join("\n\n");

  const startedAt = Date.now();
  try {
    if (binaryAttachments.length > 0) {
      const rawOutput = await generateMultimodalAnalysis(
        combinedTextInput,
        binaryAttachments
      );
      const sourceText = [combinedTextInput, rawOutput.sourceTranscript.trim()]
        .filter(Boolean)
        .join("\n\n");
      const verified = applyRules(sourceText, rawOutput);
      const elapsedMs = Date.now() - startedAt;
      return NextResponse.json(
        { ...verified, sourceText },
        {
          status: 200,
          headers: { "Server-Timing": `analyse;dur=${elapsedMs}` },
        }
      );
    }

    const rawOutput = await generateAnalysis(combinedTextInput);
    const verified = applyRules(combinedTextInput, rawOutput);
    const elapsedMs = Date.now() - startedAt;
    return NextResponse.json(
      textFiles.length > 0 ? { ...verified, sourceText: combinedTextInput } : verified,
      {
        status: 200,
        headers: { "Server-Timing": `analyse;dur=${elapsedMs}` },
      }
    );
  } catch (err) {
    if (err instanceof ModelTimeoutError) {
      return apiError(504, "TIMEOUT", err.message);
    }
    if (err instanceof ModelOutputError) {
      return apiError(502, "MODEL_ERROR", err.message);
    }
    return apiError(
      502,
      "MODEL_ERROR",
      "Analysis failed unexpectedly. Please try again."
    );
  }
}
