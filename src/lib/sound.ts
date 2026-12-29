"use client";

export type SoundKind = "tap" | "open" | "success" | "error" | "close";

const MUTE_KEY = "briefready:sound:muted:v1";

let audioCtx: AudioContext | null = null;
let mutedCache: boolean | null = null;
const listeners = new Set<() => void>();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  if (mutedCache !== null) return mutedCache;
  if (typeof window === "undefined") return false;
  try {
    mutedCache = window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    mutedCache = false;
  }
  return mutedCache;
}

export function setSoundMuted(muted: boolean): void {
  mutedCache = muted;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }
  for (const fn of listeners) fn();
}

export function subscribeSoundPref(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function playTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
    delay?: number;
  }
) {
  const start = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.freq, start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, opts.endFreq),
      start + opts.duration
    );
  }
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(opts.gain, start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + opts.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + opts.duration + 0.01);
}

/**
 * Plays subtle, Apple-style synthesized UI micro-sounds via Web Audio API.
 * Zero external audio files, respects mute preference, gracefully no-ops in tests/SSR.
 */
export function playSound(kind: SoundKind): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (kind) {
      case "tap":
        playTone(ctx, { freq: 620, endFreq: 420, duration: 0.045, gain: 0.032, type: "triangle" });
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(6);
        }
        break;
      case "open":
        playTone(ctx, { freq: 440, endFreq: 660, duration: 0.085, gain: 0.03, type: "sine" });
        break;
      case "close":
        playTone(ctx, { freq: 520, endFreq: 340, duration: 0.07, gain: 0.024, type: "sine" });
        break;
      case "success":
        playTone(ctx, { freq: 523.25, duration: 0.11, gain: 0.035, type: "sine" });
        playTone(ctx, { freq: 659.25, duration: 0.16, gain: 0.035, type: "sine", delay: 0.065 });
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate([8, 25, 10]);
        }
        break;
      case "error":
        playTone(ctx, { freq: 240, endFreq: 190, duration: 0.11, gain: 0.035, type: "triangle" });
        playTone(ctx, { freq: 190, endFreq: 160, duration: 0.13, gain: 0.03, type: "triangle", delay: 0.09 });
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate([18, 30, 18]);
        }
        break;
    }
  } catch {
    // Ignore audio context edge errors on restricted devices
  }
}
