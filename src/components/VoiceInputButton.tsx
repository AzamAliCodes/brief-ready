"use client";

import { Check, Loader2, Mic, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { playSound } from "@/lib/sound";
import {
  decodeAudioTo16kPcm,
  fetchCachedBinary,
  formatRecordDuration,
  formatTinyAsrWords,
  gunzipIfNeeded,
  resolveDetectedLang,
  TINYASR_AUTO_CANDIDATES,
  TINYASR_CACHE_NAME,
  TINYASR_LID_URL,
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
  onError?: (message: string | null) => void;
  onActiveChange?: (active: boolean) => void;
}

type Stage =
  | "idle"
  | "requesting"
  | "recording"
  | "decoding"
  | "detecting"
  | "downloading"
  | "loading"
  | "transcribing";

const BAR_COUNT = 32;
const DETECT_MAX_SAMPLES = 16000 * 8; // First 8 s is plenty for language detection
const MIN_AUDIO_SAMPLES = 4000; // 0.25 s at 16 kHz
const LAST_LANG_KEY = "briefready:voice:last-lang";

export function VoiceInputButton({
  disabled = false,
  onTranscript,
  onError,
  onActiveChange,
}: VoiceInputButtonProps) {
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [recordSec, setRecordSec] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.2));

  const workerRef = useRef<Worker | null>(null);
  const workerReadyRef = useRef(false);
  const lidReadyRef = useRef(false);
  const warmupPromiseRef = useRef<Promise<Worker> | null>(null);
  const loadedModelsRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const reportError = (msg: string | null) => {
    onError?.(msg);
  };

  function cleanupAudioVisuals() {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setLevels(Array(BAR_COUNT).fill(0.2));
  }

  useEffect(() => {
    onActiveChange?.(stage !== "idle" && stage !== "requesting");
  }, [stage, onActiveChange]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      workerRef.current?.terminate();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (audioCtxRef.current) void audioCtxRef.current.close().catch(() => {});
    };
  }, []);

  function startWaveform(stream: MediaStream) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      src.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastTick = 0;

      const loop = (now: number) => {
        if (now - lastTick >= 70) {
          lastTick = now;
          analyser.getByteFrequencyData(data);
          const next: number[] = [];
          for (let i = 0; i < BAR_COUNT; i++) {
            const idx = Math.min(data.length - 1, Math.floor((i * data.length) / BAR_COUNT));
            const norm = (data[idx] ?? 0) / 255;
            next.push(Math.max(0.16, Math.min(1, norm * 1.15)));
          }
          setLevels(next);
        }
        rafRef.current = window.requestAnimationFrame(loop);
      };
      rafRef.current = window.requestAnimationFrame(loop);
    } catch {
      // Waveform is purely decorative; recording still works without Web Audio analyser.
    }
  }

  function ensureEngineReady(silent = false): Promise<Worker> {
    if (workerRef.current && workerReadyRef.current && lidReadyRef.current) {
      return Promise.resolve(workerRef.current);
    }
    if (warmupPromiseRef.current) {
      return warmupPromiseRef.current;
    }

    const promise = (async () => {
      const worker = workerRef.current ?? new Worker(TINYASR_WORKER_URL);
      workerRef.current = worker;

      if (!silent) {
        setStage("downloading");
        setProgress(0);
      }

      // Fetch WASM, Silero VAD, and TinyLID in parallel instead of serially.
      const [wasmBuf, vadGz, lidGz] = await Promise.all([
        workerReadyRef.current
          ? Promise.resolve(null)
          : fetch(TINYASR_WASM_URL).then((r) => {
              if (!r.ok) throw new Error("Could not load voice engine.");
              return r.arrayBuffer();
            }),
        workerReadyRef.current
          ? Promise.resolve(null)
          : fetchCachedBinary(TINYASR_VAD_URL),
        lidReadyRef.current
          ? Promise.resolve(null)
          : fetchCachedBinary(TINYASR_LID_URL),
      ]);

      if (!workerReadyRef.current && wasmBuf && vadGz) {
        const vadBuf = await gunzipIfNeeded(vadGz);
        await new Promise<void>((resolve, reject) => {
          const onMsg = (ev: MessageEvent) => {
            if (ev.data?.type === "ready") {
              worker.removeEventListener("message", onMsg);
              workerReadyRef.current = true;
              resolve();
            } else if (ev.data?.type === "error") {
              worker.removeEventListener("message", onMsg);
              reject(new Error(ev.data.text || "Could not start voice engine."));
            }
          };
          worker.addEventListener("message", onMsg);
          worker.postMessage({ type: "init", wasm: wasmBuf, vad: vadBuf }, [
            wasmBuf,
            vadBuf,
          ]);
        });
      }

      if (!lidReadyRef.current && lidGz) {
        const lidBuf = await gunzipIfNeeded(lidGz);
        await new Promise<void>((resolve, reject) => {
          const onMsg = (ev: MessageEvent) => {
            if (ev.data?.type === "lid-ready") {
              worker.removeEventListener("message", onMsg);
              lidReadyRef.current = true;
              resolve();
            } else if (ev.data?.type === "error") {
              worker.removeEventListener("message", onMsg);
              reject(new Error(ev.data.text || "Could not start auto-detect."));
            }
          };
          worker.addEventListener("message", onMsg);
          worker.postMessage({ type: "lid", buf: lidBuf }, [lidBuf]);
        });
      }

      return worker;
    })().catch((err) => {
      warmupPromiseRef.current = null;
      throw err;
    });

    warmupPromiseRef.current = promise;
    return promise;
  }

  async function prewarmCachedModel(worker: Worker) {
    if (typeof window === "undefined" || typeof caches === "undefined") return;
    try {
      const saved = window.localStorage.getItem(LAST_LANG_KEY);
      if (saved !== "en" && saved !== "hi") return;
      const cfg = TINYASR_MODELS[saved];
      if (loadedModelsRef.current.has(cfg.file)) return;
      const cache = await caches.open(TINYASR_CACHE_NAME);
      const hit = await cache.match(cfg.url);
      if (!hit) return;
      const buf = await gunzipIfNeeded(await hit.arrayBuffer());
      await new Promise<void>((resolve) => {
        const onMsg = (ev: MessageEvent) => {
          if (ev.data?.type === "loaded" && ev.data.file === cfg.file) {
            worker.removeEventListener("message", onMsg);
            loadedModelsRef.current.add(cfg.file);
            resolve();
          } else if (ev.data?.type === "error") {
            worker.removeEventListener("message", onMsg);
            resolve();
          }
        };
        worker.addEventListener("message", onMsg);
        worker.postMessage({ type: "model", file: cfg.file, buf }, [buf]);
      });
    } catch {
      // Best-effort preload only.
    }
  }

  function detectLang(
    worker: Worker,
    pcm: Float32Array
  ): Promise<{ lang: TinyAsrLang; hasSpeech: boolean }> {
    return new Promise((resolve, reject) => {
      const onMsg = (ev: MessageEvent) => {
        if (ev.data?.type === "detected") {
          worker.removeEventListener("message", onMsg);
          resolve({
            lang: resolveDetectedLang(ev.data.lang),
            hasSpeech: Boolean(ev.data.hasSpeech),
          });
        } else if (ev.data?.type === "error") {
          worker.removeEventListener("message", onMsg);
          reject(new Error(ev.data.text || "Language detection failed."));
        }
      };
      worker.addEventListener("message", onMsg);
      const sampleCount = Math.min(pcm.length, DETECT_MAX_SAMPLES);
      const copy = pcm.slice(0, sampleCount);
      worker.postMessage(
        { type: "detect", pcm: copy, candidates: TINYASR_AUTO_CANDIDATES },
        [copy.buffer]
      );
    });
  }

  function loadModelIntoWorker(
    worker: Worker,
    selectedLang: TinyAsrLang,
    signal: AbortSignal
  ): Promise<void> {
    const cfg = TINYASR_MODELS[selectedLang];
    if (loadedModelsRef.current.has(cfg.file)) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const onMsg = (ev: MessageEvent) => {
        if (ev.data?.type === "loaded" && ev.data.file === cfg.file) {
          worker.removeEventListener("message", onMsg);
          loadedModelsRef.current.add(cfg.file);
          resolve();
        } else if (ev.data?.type === "error") {
          worker.removeEventListener("message", onMsg);
          reject(new Error(ev.data.text || "Could not load voice model."));
        }
      };
      worker.addEventListener("message", onMsg);

      (async () => {
        setStage("downloading");
        setProgress(0);
        const gz = await fetchCachedBinary(
          cfg.url,
          (pct) => setProgress(pct),
          signal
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
    reportError(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setStage("decoding");
      const [pcm, worker] = await Promise.all([
        decodeAudioTo16kPcm(blob),
        ensureEngineReady(true),
      ]);

      if (pcm.length < MIN_AUDIO_SAMPLES) {
        reportError("No clear speech detected. Please try speaking again.");
        playSound("error");
        return;
      }

      setStage("detecting");
      const detected = await detectLang(worker, pcm);
      if (!detected.hasSpeech) {
        reportError("No clear speech detected. Please try speaking again.");
        playSound("error");
        return;
      }

      try {
        window.localStorage.setItem(LAST_LANG_KEY, detected.lang);
      } catch {
        // ignore storage failure
      }

      const cfg = TINYASR_MODELS[detected.lang];
      await loadModelIntoWorker(worker, detected.lang, controller.signal);

      setStage("transcribing");
      setProgress(0);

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
        reportError("No clear speech detected. Please try speaking again.");
        playSound("error");
      } else {
        onTranscript(text);
        playSound("success");
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        reportError(null);
      } else {
        reportError(
          err instanceof Error
            ? err.message
            : "Could not transcribe your voice. Please try again."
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
    if (disabled || stage !== "idle") return;
    reportError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      reportError("Microphone recording isn't supported in this browser.");
      playSound("error");
      return;
    }

    setStage("requesting");
    try {
      // Triggers the browser's native Allow/Block microphone popup directly.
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
        cleanupAudioVisuals();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        chunksRef.current = [];
        void transcribeBlob(blob);
      };

      recorder.start();
      startWaveform(stream);
      setRecordSec(0);
      setStage("recording");
      // Overlap WASM + VAD + LID download/init with the user speaking.
      void ensureEngineReady(true)
        .then((worker) => prewarmCachedModel(worker))
        .catch(() => {});
      timerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch (err) {
      setStage("idle");
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        reportError(
          "Microphone access is blocked. Allow it in your browser settings and try again."
        );
      } else if (name === "NotFoundError") {
        reportError("No microphone found on this device.");
      } else {
        reportError("Could not start the microphone. Please try again.");
      }
      playSound("error");
    }
  }

  function handleStopAndTranscribe() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    chunksRef.current = [];
    cleanupAudioVisuals();
    setStage("idle");
    setProgress(0);
    reportError(null);
  }

  if (stage === "idle" || stage === "requesting") {
    return (
      <button
        type="button"
        disabled={disabled || stage === "requesting"}
        onClick={handleStartMic}
        aria-label="Start voice dictation"
        title="Speak"
        className="glass-pill inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-white/15 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
      >
        {stage === "requesting" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ink" aria-hidden="true" />
        ) : (
          <Mic className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
        )}
      </button>
    );
  }

  if (stage === "recording") {
    return (
      <div
        role="group"
        aria-label="Recording voice"
        className="flex h-10 w-full items-center gap-2.5 rounded-full border border-white/25 bg-white/10 px-2 backdrop-blur-md sm:h-9 sm:gap-3"
      >
        <button
          type="button"
          onClick={handleCancel}
          aria-label="Cancel recording"
          title="Cancel"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-200 transition hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div
          className="flex h-5 min-w-0 flex-1 items-center justify-between gap-[2px] overflow-hidden px-1 sm:gap-[3px]"
          aria-hidden="true"
        >
          {levels.map((lvl, i) => (
            <span
              key={i}
              className="w-[2.5px] shrink-0 rounded-full bg-white/90 transition-[height] duration-75 sm:w-[3px]"
              style={{ height: `${Math.round(3 + lvl * 17)}px` }}
            />
          ))}
        </div>

        <span className="shrink-0 text-xs font-medium tabular-nums text-white">
          {formatRecordDuration(recordSec)}
        </span>

        <button
          type="button"
          onClick={handleStopAndTranscribe}
          aria-label="Stop and transcribe"
          title="Done"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-neutral-950 transition hover:opacity-90"
        >
          <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const showExactBar = stage === "downloading" || stage === "transcribing";

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-10 w-full items-center gap-3 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-medium text-ink backdrop-blur-md sm:h-9"
    >
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-300" aria-hidden="true" />
      <span className="shrink-0 whitespace-nowrap">
        {stage === "decoding" && "Processing…"}
        {stage === "detecting" && "Detecting…"}
        {stage === "downloading" && `Preparing… ${progress}%`}
        {stage === "loading" && "Starting…"}
        {stage === "transcribing" && `Transcribing… ${progress}%`}
      </span>
      <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/12">
        <div
          className={`h-full rounded-full bg-emerald-400 transition-all duration-200 ${
            showExactBar ? "" : "w-1/3 animate-pulse"
          }`}
          style={showExactBar ? { width: `${Math.max(5, progress)}%` } : undefined}
        />
      </div>
      <button
        type="button"
        onClick={handleCancel}
        aria-label="Cancel voice transcription"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-white/15 hover:text-white"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
