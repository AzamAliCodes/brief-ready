export const CLIENT_FETCH_TIMEOUT_MS = 32_000;

export class ClientTimeoutError extends Error {
  constructor(
    message = "The server took too long to respond. Please try again in a moment."
  ) {
    super(message);
    this.name = "ClientTimeoutError";
  }
}

/**
 * Wraps fetch with an AbortController deadline so loading spinners can never
 * hang indefinitely when a remote host stalls or drops a connection.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = CLIENT_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ClientTimeoutError();
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}
