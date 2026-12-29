import { NextResponse } from "next/server";
import {
  ModelOutputError,
  ModelTimeoutError,
  generateReplyUpdates,
} from "@/lib/ai/client";
import { apiError, readJsonBodyWithLimit } from "@/lib/api-helpers";
import { mergeReply } from "@/lib/merge";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";
import { ReplyRequest } from "@/lib/schema";

export const runtime = "nodejs";
export const maxDuration = 35;

export async function POST(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`reply:${ip}`);
  if (!limit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      "Too many requests. Please wait a minute and try again."
    );
  }

  const body = await readJsonBodyWithLimit(request);
  if (!body.ok) return body.response;

  const parsed = ReplyRequest.safeParse(body.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid reply input.";
    return apiError(400, "INVALID_INPUT", firstIssue);
  }

  const startedAt = Date.now();
  try {
    const rawUpdates = await generateReplyUpdates(
      parsed.data.project,
      parsed.data.reply
    );
    const merged = mergeReply(
      parsed.data.project,
      parsed.data.reply,
      rawUpdates
    );
    const elapsedMs = Date.now() - startedAt;
    return NextResponse.json(merged, {
      status: 200,
      headers: { "Server-Timing": `reply;dur=${elapsedMs}` },
    });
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
      "Failed to process client reply. Please try again."
    );
  }
}
