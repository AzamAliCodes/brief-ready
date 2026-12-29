"use client";

import { Check, Pencil, RotateCcw, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  applyWallpaperToDocument,
  compressImageToDataUrl,
  DEFAULT_WALLPAPER,
  getServerWallpaperSnapshot,
  getWallpaperSnapshot,
  saveWallpaper,
  type SavedWallpaper,
  subscribeWallpaper,
  WALLPAPER_PRESETS,
} from "@/lib/wallpaper";

export function WallpaperPicker() {
  const [open, setOpen] = useState(false);
  const active = useSyncExternalStore(
    subscribeWallpaper,
    getWallpaperSnapshot,
    getServerWallpaperSnapshot
  );
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    applyWallpaperToDocument(active);
  }, [active]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function handlePointerDown(e: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  function selectWallpaper(next: SavedWallpaper) {
    setError(null);
    applyWallpaperToDocument(next);
    if (!saveWallpaper(next) && next.type === "custom") {
      setError("Image applied for this session, but it is too large to save.");
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a PNG, JPG, or WebP image.");
      return;
    }

    setIsUploading(true);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      selectWallpaper({ type: "custom", dataUrl });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not upload that image."
      );
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div
      ref={containerRef}
      className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6"
    >
      {open && (
        <div
          role="dialog"
          aria-label="Choose wallpaper"
          className="glass-dock mb-3 w-[276px] max-w-[calc(100vw-2rem)] rounded-3xl p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-white">
              Wallpaper
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close wallpaper picker"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-stone-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {WALLPAPER_PRESETS.map((preset) => {
              const isSelected =
                active.type === "preset" && active.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    selectWallpaper({ type: "preset", id: preset.id })
                  }
                  aria-pressed={isSelected}
                  className={`group relative h-[76px] cursor-pointer overflow-hidden rounded-2xl border transition-all ${
                    isSelected
                      ? "border-white/90 ring-2 ring-white/45"
                      : "border-white/15 hover:border-white/40"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preset.src}
                    alt={`${preset.label} wallpaper`}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <span className="absolute right-2 bottom-1.5 left-2 flex items-center justify-between text-xs font-medium text-white">
                    <span>{preset.label}</span>
                    {isSelected && (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white text-neutral-950">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {active.type === "custom" && (
            <div className="mt-2.5 flex items-center gap-2.5 rounded-2xl border border-white/30 bg-white/10 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={active.dataUrl}
                alt="Custom wallpaper preview"
                className="h-9 w-12 rounded-lg object-cover"
              />
              <span className="flex-1 text-xs font-medium text-white">
                Custom image
              </span>
              <button
                type="button"
                onClick={() => selectWallpaper(DEFAULT_WALLPAPER)}
                aria-label="Reset to default wallpaper"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-stone-300 hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="glass-pill mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20 disabled:cursor-wait disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isUploading ? "Uploading…" : "Upload image"}</span>
          </button>

          {error && (
            <p className="mt-2 text-center text-[11px] leading-snug text-rose-200">
              {error}
            </p>
          )}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Customize wallpaper"
          title="Customize wallpaper"
          className={`glass-pill flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-stone-200 hover:bg-white/20 hover:text-white ${
            open ? "border-white/50 bg-white/20 text-white" : ""
          }`}
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
