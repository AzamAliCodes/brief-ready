"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Mic, Square, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { playSound } from "@/lib/sound";
import {
  decodeAudioTo16kPcm,
  fetchCachedBinary,
  formatTinyAsrWords,
  gunzipIfNeeded,
  isModelCached,
  TINYASR_MODELS,
  TINYASR_VAD_URL,
  TINYASR_WASM_URL,
  TINYASR_WORKER_URL,
  type TinyAsrLang,
  type TinyAsrWord,
} from "@/lib/tinyasr";

interface VoiceInputButtonProps {
  disabled?: boolean;
  onTranscript: (text: string) => void;
}

type Stage =
  | "idle"
  | "recording"
  | "decoding"
  | "downloading"
  | "loading"
  | "transcribing";

export function VoiceInputButton({
  disabled = false,
  onTranscript,
}: VoiceInputButtonProps) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<TinyAsrLang>("en");
  const [cached, setCached] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [recordSec, setRecordSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const workerReadyRef = useRef(false);
  const loadedModelsRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    isModelCached(lang).then((hit) => {
      if (active) setCached(hit);
    });
    return () => {
      active = false;
    };
  }, [lang, open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && stage === "idle") setOpen(false);
    }
    function onPointer(e: PointerEvent) {
      if (
        stage === "idle" &&
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open, stage]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      workerRef.current?.terminate();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  function ensureWorker(): Promise<Worker> {
    if (workerRef.current && workerReadyRef.current) {
      return Promise.resolve(workerRef.current);
    }
    return new Promise((resolve, reject) => {
      const worker = workerRef.current ?? new Worker(TINYASR_WORKER_URL);
      workerRef.current = worker;

      const onMsg = (ev: MessageEvent) => {
        if (ev.data?.type === "ready") {
          worker.removeEventListener("message", onMsg);
          workerReadyRef.current = true;
          resolve(worker);
        } else if (ev.data?.type === "error") {
          worker.removeEventListener("message", onMsg);
          reject(new Error(ev.data.text || "Could not initialise TinyASR."));
        }
      };
      worker.addEventListener("message", onMsg);

      (async () => {
        const controller = new AbortController();
        abortRef.current = controller;
        setStage("downloading");
        setProgress(0);
        const [wasmBuf, vadGz] = await Promise.all([
          fetch(TINYASR_WASM_URL, { signal: controller.signal }).then((r) => {
            if (!r.ok) throw new Error("Could not load tinyasr.wasm.");
            return r.arrayBuffer();
          }),
          fetchCachedBinary(TINYASR_VAD_URL, undefined, controller.signal),
        ]);
        const vadBuf = await gunzipIfNeeded(vadGz);
        worker.postMessage({ type: "init", wasm: wasmBuf, vad: vadBuf }, [
          wasmBuf,
          vadBuf,
        ]);
      })().catch((err) => {
        worker.removeEventListener("message", onMsg);
        reject(err);
      });
    });
  }

  function loadModelIntoWorker(
    worker: Worker,
    selectedLang: TinyAsrLang
  ): Promise<void> {
    const cfg = TINYASR_MODELS[selectedLang];
    if (loadedModelsRef.current.has(cfg.file)) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const onMsg = (ev: MessageEvent) => {
        if (ev.data?.type === "loaded" && ev.data.file === cfg.file) {
          worker.removeEventListener("message", onMsg);
          loadedModelsRef.current.add(cfg.file);
          setCached(true);
          resolve();
        } else if (ev.data?.type === "error") {
          worker.removeEventListener("message", onMsg);
          reject(new Error(ev.data.text || "Could not load language model."));
        }
      };
      worker.addEventListener("message", onMsg);

      (async () => {
        const controller = new AbortController();
        abortRef.current = controller;
        setStage("downloading");
        setProgress(0);
        const gz = await fetchCachedBinary(
          cfg.url,
          (pct) => setProgress(pct),
          controller.signal
        );
        setStage("loading");
        const buf = await gunzipIfNeeded(gz);
        worker.postMessage({ type: "model", file: cfg.file, buf }, [buf]);
      })().catch((err) => {
        worker.removeEventListener("message", onMsg);
        reject(err);
      });
    });
  }

  async function transcribeBlob(blob: Blob) {
    setError(null);
    try {
      setStage("decoding");
      const pcm = await decodeAudioTo16kPcm(blob);
      const worker = await ensureWorker();
      await loadModelIntoWorker(worker, lang);

      setStage("transcribing");
      setProgress(0);
      const cfg = TINYASR_MODELS[lang];

      const words = await new Promise<TinyAsrWord[]>((resolve, reject) => {
        const onMsg = (ev: MessageEvent) => {
          if (ev.data?.type === "progress") {
            setProgress(Math.round((ev.data.done ?? 0) * 100));
          } else if (ev.data?.type === "done") {
            worker.removeEventListener("message", onMsg);
            resolve(ev.data.words ?? []);
          } else if (ev.data?.type === "error") {
            worker.removeEventListener("message", onMsg);
            reject(new Error(ev.data.text || "Transcription failed."));
          }
        };
        worker.addEventListener("message", onMsg);
        worker.postMessage(
          { type: "transcribe", file: cfg.file, lang: cfg.lang, pcm },
          [pcm.buffer]
        );
      });

      const text = formatTinyAsrWords(words);
      if (!text) {
        setError("No clear speech detected. Try a clearer recording or switch language.");
        playSound("error");
      } else {
        onTranscript(text);
        playSound("success");
        setOpen(false);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setError(null);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Could not transcribe audio locally."
        );
        playSound("error");
      }
    } finally {
      setStage("idle");
      setProgress(0);
      abortRef.current = null;
    }
  }

  async function handleStartMic() {
    setError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Microphone recording isn't supported in this browser. Upload an audio file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        chunksRef.current = [];
        void transcribeBlob(blob);
      };

      recorder.start();
      setRecordSec(0);
      setStage("recording");
      timerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      setError("Microphone permission denied. Allow mic access or upload a voice note.");
    }
  }

  function handleStopMic() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setStage("idle");
    setProgress(0);
    setError(null);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void transcribeBlob(file);
  }

  const busy = stage !== "idle" && stage !== "recording";
  const cfg = TINYASR_MODELS[lang];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Voice input (offline TinyASR)"
        title="Voice note or mic (offline TinyASR)"
        className={`glass-pill inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-white/15 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 ${
          open ? "border-white/40 bg-white/18 text-white" : ""
        }`}
      >
        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Offline voice input"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="glass-dock absolute bottom-11 left-0 z-40 w-[290px] max-w-[calc(100vw-2rem)] rounded-3xl p-4 sm:w-[310px]"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-white">
                  Voice to text (Offline)
                </h2>
                <p className="text-[10.5px] text-ink-muted">
                  Telegram TinyASR · stays on device
                </p>
              </div>
              {stage === "idle" && (
                <button
                  type="button"
                  data-sound="close"
                  onClick={() => setOpen(false)}
                  aria-label="Close voice input"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Language switch */}
            <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-full border border-white/12 bg-black/25 p-1">
              {(["en", "hi"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  disabled={stage !== "idle"}
                  onClick={() => setLang(code)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    lang === code
                      ? "glass-btn-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {code === "en" ? "English" : "Hindi / Hinglish"}
                </button>
              ))}
            </div>

            <p className="mb-3 text-[11px] text-ink-muted">
              {cfg.hint}{" "}
              {!cached && (
                <span className="text-stone-300">
                  (~{cfg.approxMb} MB downloaded once)
                </span>
              )}
            </p>

            {stage === "idle" && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleStartMic}
                  className="glass-btn-ink inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold hover:opacity-90"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Record</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Voice note</span>
                </button>
              </div>
            )}

            {stage === "recording" && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-medium tabular-nums text-rose-100">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                  Recording {recordSec}s
                </span>
                <button
                  type="button"
                  onClick={handleStopMic}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-neutral-950"
                >
                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  Stop
                </button>
              </div>
            )}

            {busy && (
              <div className="space-y-2 rounded-2xl border border-white/15 bg-black/25 p-3">
                <div className="flex items-center justify-between gap-2 text-xs text-ink">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-300" />
                    {stage === "decoding" && "Decoding audio…"}
                    {stage === "downloading" && `Downloading model… ${progress}%`}
                    {stage === "loading" && "Starting TinyASR…"}
                    {stage === "transcribing" && `Transcribing… ${progress}%`}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="text-[11px] text-ink-muted underline hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
                {(stage === "downloading" || stage === "transcribing") && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-200"
                      style={{ width: `${Math.max(4, progress)}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.ogg,.opus,.mp3,.wav,.m4a,.webm"
              onChange={handleFileChange}
              className="hidden"
            />

            {error && (
              <p className="mt-2.5 text-[11px] leading-snug text-rose-200">
                {error}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
