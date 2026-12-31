"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUp,
  FileCode,
  FileJson,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ACCEPTED_DOC_ATTR,
  ACCEPTED_IMAGE_ATTR,
  fileToAttachment,
  formatFileSize,
  getMediaKind,
  MAX_MEDIA_FILES,
  validateMediaFiles,
  type ClientMediaAttachment,
} from "@/lib/media";
import { MAX_REQUEST_LENGTH, MIN_REQUEST_LENGTH } from "@/lib/schema";
import { QUICK_EXAMPLES } from "@/lib/sample";
import { BlurText } from "./BlurText";
import { VoiceInputButton } from "./VoiceInputButton";

interface RequestInputProps {
  value: string;
  onChange: (value: string) => void;
  attachments: ClientMediaAttachment[];
  onAttachmentsChange: (items: ClientMediaAttachment[]) => void;
  onAnalyse: () => void;
  isLoading: boolean;
  error: string | null;
}

function DocumentBadge({ mimeType, name }: { mimeType: string; name: string }) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";

  if (mimeType === "application/pdf" || ext === "pdf") {
    return (
      <span
        className="inline-flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/22 text-rose-200"
        aria-hidden="true"
      >
        <FileText className="h-3.5 w-3.5" />
        <span className="mt-px text-[7px] font-bold leading-none tracking-wider">PDF</span>
      </span>
    );
  }
  if (mimeType === "application/json" || ext === "json") {
    return (
      <span
        className="inline-flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/22 text-amber-200"
        aria-hidden="true"
      >
        <FileJson className="h-3.5 w-3.5" />
        <span className="mt-px text-[7px] font-bold leading-none tracking-wider">JSON</span>
      </span>
    );
  }
  if (mimeType === "text/csv" || ext === "csv") {
    return (
      <span
        className="inline-flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/22 text-emerald-200"
        aria-hidden="true"
      >
        <FileSpreadsheet className="h-3.5 w-3.5" />
        <span className="mt-px text-[7px] font-bold leading-none tracking-wider">CSV</span>
      </span>
    );
  }
  if (mimeType === "text/markdown" || ext === "md" || ext === "markdown") {
    return (
      <span
        className="inline-flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/22 text-sky-200"
        aria-hidden="true"
      >
        <FileCode className="h-3.5 w-3.5" />
        <span className="mt-px text-[7px] font-bold leading-none tracking-wider">MD</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-xl border border-white/20 bg-white/12 text-stone-200"
      aria-hidden="true"
    >
      <FileText className="h-3.5 w-3.5" />
      <span className="mt-px text-[7px] font-bold leading-none tracking-wider">TXT</span>
    </span>
  );
}

export function RequestInput({
  value,
  onChange,
  attachments,
  onAttachmentsChange,
  onAnalyse,
  isLoading,
  error,
}: RequestInputProps) {
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!showAttachMenu) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setShowAttachMenu(false);
    }
    function onPointer(e: PointerEvent) {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node)
      ) {
        setShowAttachMenu(false);
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [showAttachMenu]);

  const trimmedLen = value.trim().length;
  const totalLen = value.length;
  const hasAttachments = attachments.length > 0;
  const tooShort = !hasAttachments && trimmedLen > 0 && trimmedLen < MIN_REQUEST_LENGTH;
  const tooLong = totalLen > MAX_REQUEST_LENGTH;
  const canSubmit =
    !isLoading &&
    totalLen <= MAX_REQUEST_LENGTH &&
    (trimmedLen >= MIN_REQUEST_LENGTH || hasAttachments);

  async function handleIncomingFiles(files: File[]) {
    if (files.length === 0 || isLoading) return;
    setMediaError(null);
    const { accepted, error: validationError } = validateMediaFiles(
      attachments,
      files
    );
    if (validationError) setMediaError(validationError);
    if (accepted.length === 0) return;

    try {
      const encoded = await Promise.all(
        accepted.map(({ file, mimeType }) => fileToAttachment(file, mimeType))
      );
      onAttachmentsChange([...attachments, ...encoded]);
    } catch (err) {
      setMediaError(
        err instanceof Error ? err.message : "Could not read attached file."
      );
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    void handleIncomingFiles(list);
  }

  function handleRemoveAttachment(id: string) {
    onAttachmentsChange(attachments.filter((item) => item.id !== id));
    setMediaError(null);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    if (!isLoading) setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    if (isLoading) return;
    const files = Array.from(e.dataTransfer.files);
    void handleIncomingFiles(files);
  }

  const inlineNotice = voiceError || mediaError;

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.75rem)] max-w-[740px] flex-col justify-center px-4 pb-16 pt-8 sm:px-6">
      <BlurText
        text="Turn a messy client message into a clear brief."
        className="mb-6 text-center text-[26px] font-semibold tracking-tight text-ink sm:text-[32px]"
      />

      <motion.section
        aria-label="Project request input"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className={`glass-panel relative rounded-3xl transition focus-within:border-white/30 focus-within:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.28)] ${
          isDragging ? "border-emerald-300/60 bg-white/[0.08]" : ""
        }`}
      >
        <label htmlFor="project-request-textarea" className="sr-only">
          Original client request
        </label>
        <textarea
          id="project-request-textarea"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={isLoading}
          rows={6}
          placeholder="Paste the client's email, message, or drop images & PDFs…"
          className="w-full resize-none rounded-t-2xl bg-transparent px-4 pt-4 pb-2 text-base leading-relaxed text-ink placeholder:text-ink-muted/75 focus:outline-none disabled:opacity-60 sm:px-5 sm:pt-5 sm:text-[15px]"
          aria-describedby="request-counter"
        />

        {attachments.length > 0 && !voiceActive && (
          <div className="flex flex-wrap gap-2 px-4 pb-1.5 sm:px-5">
            {attachments.map((att) => {
              const isImage = getMediaKind(att.mimeType) === "image";
              return (
                <span
                  key={att.id}
                  className="glass-pill inline-flex max-w-full items-center gap-2 rounded-2xl py-1 pr-2 pl-1 text-xs text-ink"
                >
                  {isImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={`data:${att.mimeType};base64,${att.dataBase64}`}
                      alt={att.name}
                      className="h-8 w-8 shrink-0 rounded-xl border border-white/15 object-cover"
                    />
                  ) : (
                    <DocumentBadge mimeType={att.mimeType} name={att.name} />
                  )}
                  <span className="max-w-[140px] truncate">{att.name}</span>
                  <span className="text-[10.5px] tabular-nums text-ink-muted">
                    {formatFileSize(att.sizeBytes)}
                  </span>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleRemoveAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-white/15 hover:text-white disabled:opacity-40"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <div className="flex min-h-[56px] items-center justify-between gap-2 px-4 pb-3.5 pt-2 sm:gap-3 sm:px-5">
          <div
            className={`flex items-center gap-2 ${voiceActive ? "w-full" : "shrink-0"}`}
          >
            {!voiceActive && (
              <div ref={attachMenuRef}>
                <button
                  type="button"
                  data-sound="open"
                  disabled={isLoading || attachments.length >= MAX_MEDIA_FILES}
                  onClick={() => setShowAttachMenu((v) => !v)}
                  aria-expanded={showAttachMenu}
                  aria-haspopup="menu"
                  aria-label="Attach photos or documents"
                  title="Attach photos or documents"
                  className={`glass-pill inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-white/15 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8 ${
                    showAttachMenu ? "border-white/40 bg-white/18 text-white" : ""
                  }`}
                >
                  <Paperclip className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                </button>

                <AnimatePresence>
                  {showAttachMenu && (
                    <motion.div
                      role="menu"
                      aria-label="Attach files"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-3 bottom-[62px] left-3 z-40 rounded-2xl border border-white/25 bg-black/48 p-3 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-2xl backdrop-saturate-[160%] sm:right-auto sm:left-4 sm:w-[320px]"
                    >
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowAttachMenu(false);
                            imageInputRef.current?.click();
                          }}
                          className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/18 bg-white/[0.11] px-3 py-4 text-center transition hover:border-sky-300/55 hover:bg-white/18"
                        >
                          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/24 text-sky-200 transition group-hover:scale-105">
                            <ImageIcon className="h-6 w-6" aria-hidden="true" />
                          </span>
                          <div>
                            <p className="text-[13px] font-semibold text-white">
                              Photos
                            </p>
                            <p className="mt-0.5 text-[10.5px] leading-tight text-stone-200/90">
                              PNG, JPG, WebP, HEIC
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowAttachMenu(false);
                            docInputRef.current?.click();
                          }}
                          className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/18 bg-white/[0.11] px-3 py-4 text-center transition hover:border-emerald-300/55 hover:bg-white/18"
                        >
                          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/24 text-emerald-200 transition group-hover:scale-105">
                            <FileText className="h-6 w-6" aria-hidden="true" />
                          </span>
                          <div>
                            <p className="text-[13px] font-semibold text-white">
                              Documents
                            </p>
                            <p className="mt-0.5 text-[10.5px] leading-tight text-stone-200/90">
                              PDF, TXT, MD, CSV
                            </p>
                          </div>
                        </button>
                      </div>

                      <p className="mt-2.5 text-center text-[11px] text-stone-200/85">
                        Up to {MAX_MEDIA_FILES} files · 3 MB total
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <input
                  ref={imageInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_IMAGE_ATTR}
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <input
                  ref={docInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_DOC_ATTR}
                  onChange={handleFileInputChange}
                  className="hidden"
                />
              </div>
            )}
            <VoiceInputButton
              disabled={isLoading}
              onTranscript={(text) =>
                onChange(value.trim() ? `${value.trim()}\n${text}` : text)
              }
              onError={setVoiceError}
              onActiveChange={setVoiceActive}
            />
          </div>
          {!voiceActive && (
            <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
              <span
                id="request-counter"
                className={`text-xs tabular-nums ${
                  tooLong
                    ? "font-medium text-rose-300"
                    : tooShort
                      ? "text-amber-300"
                      : "text-ink-muted"
                }`}
              >
                {totalLen.toLocaleString()} / {MAX_REQUEST_LENGTH.toLocaleString()}
                {tooShort && ` (minimum ${MIN_REQUEST_LENGTH})`}
              </span>

              <motion.button
                type="button"
                onClick={onAnalyse}
                disabled={!canSubmit}
                whileTap={canSubmit ? { scale: 0.97 } : undefined}
                className="glass-btn-ink inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-35 sm:min-h-0"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Analysing…</span>
                  </>
                ) : (
                  <>
                    <span>Analyse request</span>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                )}
              </motion.button>
            </div>
          )}
        </div>
        {inlineNotice && (
          <div
            role="alert"
            className="mx-4 mb-3 flex items-center justify-between gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/12 px-3 py-2 text-xs text-rose-100 sm:mx-5"
          >
            <span>{inlineNotice}</span>
            <button
              type="button"
              onClick={() => {
                setVoiceError(null);
                setMediaError(null);
              }}
              aria-label="Dismiss voice message"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-rose-200 hover:bg-white/10"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}
      </motion.section>

      <AnimatePresence>
        {error && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="glass-rose mt-4 flex items-start gap-2 rounded-2xl p-3.5 text-sm text-rose-100"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-300"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium">Could not analyse request</p>
              <p className="mt-0.5 text-xs text-rose-200/90">{error}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle quick-start example chips */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        className="mt-4 flex flex-wrap items-center justify-center gap-2"
      >
        <span className="text-xs text-ink-muted">Try an example:</span>
        {QUICK_EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            disabled={isLoading}
            onClick={() => onChange(ex.text)}
            className="glass-pill min-h-[34px] rounded-full px-3.5 py-1 text-xs font-medium text-ink transition hover:-translate-y-0.5 hover:bg-white/15 disabled:opacity-50 sm:min-h-0"
          >
            {ex.label}
          </button>
        ))}
      </motion.div>
    </main>
  );
}
