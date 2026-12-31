import { NextResponse } from "next/server";
import { MAX_BODY_BYTES, type ApiErrorCodeType } from "./schema";

export function apiError(
  status: number,
  code: ApiErrorCodeType,
  message: string
): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function readJsonBodyWithLimit(
  request: Request,
  maxBytes: number = MAX_BODY_BYTES
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse }
> {
  const limitLabel =
    maxBytes >= 1024 * 1024
      ? `${(maxBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.round(maxBytes / 1024)} KB`;
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return {
        ok: false,
        response: apiError(
          413,
          "TOO_LARGE",
          `Request body exceeds the ${limitLabel} limit.`
        ),
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: apiError(400, "INVALID_INPUT", "Unable to read request body."),
    };
  }

  const byteSize = new TextEncoder().encode(rawText).byteLength;
  if (byteSize > maxBytes) {
    return {
      ok: false,
      response: apiError(
        413,
        "TOO_LARGE",
        `Request body exceeds the ${limitLabel} limit.`
      ),
    };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return {
      ok: false,
      response: apiError(400, "INVALID_INPUT", "Request body must be valid JSON."),
    };
  }
}
