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
  request: Request
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse }
> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return {
        ok: false,
        response: apiError(
          413,
          "TOO_LARGE",
          "Request body exceeds the 100 KB limit."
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
  if (byteSize > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: apiError(
        413,
        "TOO_LARGE",
        "Request body exceeds the 100 KB limit."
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
