"use client";

import { useEffect } from "react";
import { playSound } from "@/lib/sound";

/**
 * Central click sound & micro-interaction listener for all interactive controls.
 * Avoids prop-drilling playSound() across every button/link in the app.
 */
export function SoundManager() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button, a, mark[role="button"], input[type="checkbox"], [role="option"]'
      ) as HTMLElement | null;
      if (!interactive) return;
      if (interactive.dataset.sound === "none") return;
      if (
        interactive instanceof HTMLButtonElement &&
        interactive.disabled
      ) {
        return;
      }

      const explicit = interactive.dataset.sound;
      if (
        explicit === "tap" ||
        explicit === "open" ||
        explicit === "success" ||
        explicit === "error" ||
        explicit === "close"
      ) {
        playSound(explicit);
        return;
      }

      playSound("tap");
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
