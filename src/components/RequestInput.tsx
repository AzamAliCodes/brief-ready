"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUp,
  Loader2,
  X,
} from "lucide-react";
import { useState } from "react";
import { MAX_REQUEST_LENGTH, MIN_REQUEST_LENGTH } from "@/lib/schema";
import { QUICK_EXAMPLES } from "@/lib/sample";
import { BlurText } from "./BlurText";
import { VoiceInputButton } from "./VoiceInputButton";

interface RequestInputProps {
  value: string;
  onChange: (value: string) => void;
  onAnalyse: () => void;
  isLoading: boolean;
  error: string | null;
}

export function RequestInput({
  value,
  onChange,
  onAnalyse,
  isLoading,
  error,
}: RequestInputProps) {
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const trimmedLen = value.trim().length;
  const totalLen = value.length;
  const tooShort = trimmedLen > 0 && trimmedLen < MIN_REQUEST_LENGTH;
  const tooLong = totalLen > MAX_REQUEST_LENGTH;
  const canSubmit =
    !isLoading && trimmedLen >= MIN_REQUEST_LENGTH && totalLen <= MAX_REQUEST_LENGTH;

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.75rem)] max-w-[740px] flex-col justify-center px-4 pb-16 pt-8 sm:px-6">
      <BlurText
        text="Turn a messy client message into a clear brief."
        className="mb-6 text-center text-[26px] font-semibold tracking-tight text-ink sm:text-[32px]"
      />

      <motion.section
        aria-label="Project request input"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="glass-panel rounded-3xl transition focus-within:border-white/30 focus-within:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.28)]"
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
          placeholder="Paste the client's email or chat message here…"
          className="w-full resize-none rounded-t-2xl bg-transparent px-4 pt-4 pb-2 text-base leading-relaxed text-ink placeholder:text-ink-muted/75 focus:outline-none disabled:opacity-60 sm:px-5 sm:pt-5 sm:text-[15px]"
          aria-describedby="request-counter"
        />

        <div className="flex min-h-[56px] items-center justify-between gap-2 px-4 pb-3.5 pt-2 sm:gap-3 sm:px-5">
          <VoiceInputButton
            disabled={isLoading}
            onTranscript={(text) =>
              onChange(value.trim() ? `${value.trim()}\n${text}` : text)
            }
            onError={setVoiceError}
            onActiveChange={setVoiceActive}
          />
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
        {voiceError && (
          <div
            role="alert"
            className="mx-4 mb-3 flex items-center justify-between gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/12 px-3 py-2 text-xs text-rose-100 sm:mx-5"
          >
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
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
