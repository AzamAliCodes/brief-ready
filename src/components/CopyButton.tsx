"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { playSound } from "@/lib/sound";

interface CopyButtonProps {
  label: string;
  getText: () => string;
  onCopyAnnounce?: (message: string) => void;
  variant?: "default" | "subtle";
}

export function CopyButton({
  label,
  getText,
  onCopyAnnounce,
  variant = "default",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const content = getText();
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      playSound("success");
      onCopyAnnounce?.(`${label} copied to clipboard.`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = content;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        playSound("success");
        onCopyAnnounce?.(`${label} copied to clipboard.`);
        window.setTimeout(() => setCopied(false), 1800);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  const classes =
    variant === "default"
      ? "glass-pill text-ink hover:bg-white/15"
      : "glass-subtle text-ink hover:bg-white/12";

  return (
    <button
      type="button"
      data-sound="none"
      onClick={handleCopy}
      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-0 ${classes}`}
      aria-label={copied ? `${label} copied` : label}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span className="text-emerald-200">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className={label === "Copy full pack" ? "hidden sm:inline" : ""}>
            {label}
          </span>
        </>
      )}
    </button>
  );
}
