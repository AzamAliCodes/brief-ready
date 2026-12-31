export type TinyAsrLang = "en" | "hi";

export interface TinyAsrModelConfig {
  lang: TinyAsrLang;
  label: string;
  file: string;
  url: string;
  approxMb: number;
  hint: string;
}

const HF_BASE =
  "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models";

export const TINYASR_WASM_URL = "/tinyasr/tinyasr.wasm";
export const TINYASR_WORKER_URL = "/tinyasr/worker.js";
export const TINYASR_VAD_URL = `${HF_BASE}/silero_vad.onnx.gz`;
export const TINYASR_LID_URL = `${HF_BASE}/tinylid.bin.gz`;
export const TINYASR_CACHE_NAME = "briefready-tinyasr-v1";
export const TINYASR_AUTO_CANDIDATES = "en,hi";

export const TINYASR_MODELS: Record<TinyAsrLang, TinyAsrModelConfig> = {
  en: {
    lang: "en",
    label: "English",
    file: "en-ru-uk.tzf",
    url: `${HF_BASE}/en-ru-uk.tzf.gz`,
    approxMb: 33,
    hint: "Best for English client calls & voice notes.",
  },
  hi: {
    lang: "hi",
    label: "Hindi / Hinglish",
    file: "hi-mr-ur.tzf",
    url: `${HF_BASE}/hi-mr-ur.tzf.gz`,
    approxMb: 32,
    hint: "Supports Hindi with inline English words (Hinglish).",
  },
};

export interface TinyAsrWord {
  text: string;
  start?: number;
  end?: number;
  join?: boolean;
}

/** Joins TinyASR committed word tokens cleanly respecting join/paragraph markers. */
export function formatTinyAsrWords(words: TinyAsrWord[]): string {
  let out = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w.text === "\n" || w.text === "\n\n") {
      out += w.text;
      continue;
    }
    const prev = words[i - 1];
    const afterNewline = !prev || prev.text === "\n" || prev.text === "\n\n";
    out += (afterNewline || w.join ? "" : " ") + w.text;
  }
  return out.replace(/[ \t]+\n/g, "\n").trim();
}

/** Decompresses gzip buffers in-browser; passes already-plain buffers through. */
export async function gunzipIfNeeded(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const header = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (header[0] !== 0x1f || header[1] !== 0x8b) return buf;
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Your browser does not support DecompressionStream for offline models.");
  }
  const stream = new Blob([buf])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

/**
 * Fetches a remote model asset with browser Cache API persistence and byte progress.
 */
export async function fetchCachedBinary(
  url: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(TINYASR_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        onProgress?.(100);
        return cached.arrayBuffer();
      }
    } catch {
      // Cache API may be unavailable in restricted contexts; fall back to network.
    }
  }

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Could not download model file (HTTP ${res.status}).`);
  }

  const total = Number(res.headers.get("content-length") || "0");
  if (!res.body || !total) {
    const buf = await res.arrayBuffer();
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(TINYASR_CACHE_NAME);
        await cache.put(url, new Response(buf.slice(0)));
      } catch {
        // ignore cache write failure
      }
    }
    onProgress?.(100);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress?.(Math.min(99, Math.round((loaded / total) * 100)));
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(TINYASR_CACHE_NAME);
      await cache.put(url, new Response(combined.slice(0).buffer));
    } catch {
      // ignore cache write failure
    }
  }

  onProgress?.(100);
  return combined.buffer;
}

/**
 * Decodes any browser-supported audio Blob (mp3, ogg, wav, m4a, webm)
 * into mono 16 kHz Float32 PCM samples expected by TinyASR.
 */
export async function decodeAudioTo16kPcm(blob: Blob): Promise<Float32Array> {
  const arrayBuf = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const targetRate = 16000;
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, targetLength, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0).slice();
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function resolveDetectedLang(code: string | null | undefined): TinyAsrLang {
  const base = (code ?? "").toLowerCase().split("-")[0]?.trim();
  return base === "hi" ? "hi" : "en";
}

export function formatRecordDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export async function isModelCached(lang: TinyAsrLang): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    const cache = await caches.open(TINYASR_CACHE_NAME);
    const hit = await cache.match(TINYASR_MODELS[lang].url);
    return Boolean(hit);
  } catch {
    return false;
  }
}
