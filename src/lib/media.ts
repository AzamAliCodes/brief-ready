export const MAX_MEDIA_FILES = 3;
export const MAX_TOTAL_MEDIA_BYTES = 3 * 1024 * 1024; // 3 MB raw (~4 MB base64)
export const MAX_ANALYSE_BODY_BYTES = 4.5 * 1024 * 1024; // Vercel serverless limit safe margin

export const ALLOWED_IMAGE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
] as const;

export const ALLOWED_DOC_MIMES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
] as const;

export const TEXT_BASED_MIMES = new Set<string>([
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
]);

export const ALLOWED_MEDIA_MIMES: readonly string[] = [
  ...ALLOWED_IMAGE_MIMES,
  ...ALLOWED_DOC_MIMES,
];

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_MEDIA_MIMES);

const EXTENSION_MIME_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  json: "application/json",
};

export const ACCEPTED_IMAGE_ATTR = "image/*,.heic,.heif";
export const ACCEPTED_DOC_ATTR =
  "application/pdf,.pdf,.txt,.md,.markdown,.csv,.json,text/plain,text/markdown,text/csv,application/json";
export const ACCEPTED_MEDIA_ATTR = `${ACCEPTED_IMAGE_ATTR},${ACCEPTED_DOC_ATTR}`;

export type MediaKind = "image" | "pdf" | "text";

export interface ClientMediaAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
}

export function normalizeMimeType(raw: string): string {
  const base = raw.split(";")[0]?.trim().toLowerCase() ?? "";
  if (base === "image/jpg") return "image/jpeg";
  if (base === "text/x-markdown") return "text/markdown";
  return base;
}

export function resolveMimeType(file: Pick<File, "name" | "type">): string | null {
  const normalized = normalizeMimeType(file.type || "");
  if (normalized && ALLOWED_MIME_SET.has(normalized)) return normalized;

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mapped = EXTENSION_MIME_MAP[ext];
  if (mapped && ALLOWED_MIME_SET.has(mapped)) return mapped;
  return null;
}

export function getMediaKind(mimeType: string): MediaKind {
  if (mimeType === "application/pdf") return "pdf";
  if (TEXT_BASED_MIMES.has(mimeType)) return "text";
  return "image";
}

export function isTextBasedMime(mimeType: string): boolean {
  return TEXT_BASED_MIMES.has(mimeType);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateMediaFiles(
  existing: Pick<ClientMediaAttachment, "sizeBytes">[],
  incoming: Pick<File, "name" | "type" | "size">[]
): { accepted: Array<{ file: File; mimeType: string }>; error: string | null } {
  const accepted: Array<{ file: File; mimeType: string }> = [];
  let count = existing.length;
  let totalBytes = existing.reduce((sum, item) => sum + item.sizeBytes, 0);
  let error: string | null = null;

  for (const file of incoming) {
    if (count >= MAX_MEDIA_FILES) {
      error = `You can attach up to ${MAX_MEDIA_FILES} files at once.`;
      break;
    }
    const mimeType = resolveMimeType(file);
    if (!mimeType) {
      error = `"${file.name}" isn't supported. Use images (PNG, JPG, WebP, GIF, HEIC) or documents (PDF, TXT, MD, CSV, JSON).`;
      continue;
    }
    if (file.size <= 0) {
      error = `"${file.name}" is empty.`;
      continue;
    }
    if (totalBytes + file.size > MAX_TOTAL_MEDIA_BYTES) {
      error = `Total attachment size must stay under ${formatFileSize(MAX_TOTAL_MEDIA_BYTES)}.`;
      continue;
    }
    count += 1;
    totalBytes += file.size;
    accepted.push({ file: file as File, mimeType });
  }

  return { accepted, error };
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      if (comma === -1) {
        reject(new Error(`Could not read "${file.name}".`));
        return;
      }
      resolve(result.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export async function fileToAttachment(
  file: File,
  mimeType: string
): Promise<ClientMediaAttachment> {
  const dataBase64 = await readFileAsBase64(file);
  return {
    id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name.slice(0, 140) || "attachment",
    mimeType,
    sizeBytes: file.size,
    dataBase64,
  };
}
