export const WALLPAPER_STORAGE_KEY = "briefready.wallpaper.v1";

export type WallpaperPresetId = "galaxy" | "nature";

export interface WallpaperPreset {
  id: WallpaperPresetId;
  label: string;
  src: string;
}

export const WALLPAPER_PRESETS: readonly WallpaperPreset[] = [
  { id: "galaxy", label: "Galaxy", src: "/bg.jpg" },
  { id: "nature", label: "Nature", src: "/bg-nature.jpg" },
] as const;

export type SavedWallpaper =
  | { type: "preset"; id: WallpaperPresetId }
  | { type: "custom"; dataUrl: string };

export const DEFAULT_WALLPAPER: SavedWallpaper = { type: "preset", id: "galaxy" };

export function resolveWallpaperSrc(wallpaper: SavedWallpaper): string {
  if (wallpaper.type === "custom") return wallpaper.dataUrl;
  return WALLPAPER_PRESETS.find((p) => p.id === wallpaper.id)?.src ?? "/bg.jpg";
}

export function applyWallpaperToDocument(wallpaper: SavedWallpaper): void {
  if (typeof document === "undefined") return;
  const src = resolveWallpaperSrc(wallpaper);
  document.documentElement.style.setProperty("--app-bg-image", `url("${src}")`);
}

export function loadSavedWallpaper(): SavedWallpaper {
  if (typeof window === "undefined") return DEFAULT_WALLPAPER;
  try {
    const raw = window.localStorage.getItem(WALLPAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_WALLPAPER;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "type" in parsed
    ) {
      const candidate = parsed as Partial<SavedWallpaper>;
      if (
        candidate.type === "preset" &&
        (candidate.id === "galaxy" || candidate.id === "nature")
      ) {
        return { type: "preset", id: candidate.id };
      }
      if (
        candidate.type === "custom" &&
        typeof candidate.dataUrl === "string" &&
        candidate.dataUrl.startsWith("data:image/")
      ) {
        return { type: "custom", dataUrl: candidate.dataUrl };
      }
    }
  } catch {
    // Ignore malformed localStorage values and fall back to default.
  }
  return DEFAULT_WALLPAPER;
}

const wallpaperListeners = new Set<() => void>();
let sessionWallpaper: SavedWallpaper | null = null;
let cachedRawWallpaper: string | null | undefined;
let cachedWallpaper: SavedWallpaper = DEFAULT_WALLPAPER;

export function getServerWallpaperSnapshot(): SavedWallpaper {
  return DEFAULT_WALLPAPER;
}

export function getWallpaperSnapshot(): SavedWallpaper {
  if (sessionWallpaper) return sessionWallpaper;
  if (typeof window === "undefined") return DEFAULT_WALLPAPER;
  try {
    const raw = window.localStorage.getItem(WALLPAPER_STORAGE_KEY);
    if (raw === cachedRawWallpaper) return cachedWallpaper;
    cachedRawWallpaper = raw;
    cachedWallpaper = raw ? loadSavedWallpaper() : DEFAULT_WALLPAPER;
    return cachedWallpaper;
  } catch {
    return DEFAULT_WALLPAPER;
  }
}

export function subscribeWallpaper(onStoreChange: () => void): () => void {
  wallpaperListeners.add(onStoreChange);
  function handleStorage(e: StorageEvent) {
    if (e.key === null || e.key === WALLPAPER_STORAGE_KEY) {
      sessionWallpaper = null;
      cachedRawWallpaper = undefined;
      onStoreChange();
    }
  }
  window.addEventListener("storage", handleStorage);
  return () => {
    wallpaperListeners.delete(onStoreChange);
    window.removeEventListener("storage", handleStorage);
  };
}

export function saveWallpaper(wallpaper: SavedWallpaper): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = JSON.stringify(wallpaper);
    window.localStorage.setItem(WALLPAPER_STORAGE_KEY, raw);
    sessionWallpaper = null;
    cachedRawWallpaper = raw;
    cachedWallpaper = wallpaper;
    wallpaperListeners.forEach((listener) => listener());
    return true;
  } catch {
    sessionWallpaper = wallpaper;
    wallpaperListeners.forEach((listener) => listener());
    return false;
  }
}

/**
 * Downscales large uploaded photos onto a canvas so they store safely inside
 * localStorage while staying sharp behind the blurred glass background.
 */
export function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that image file."));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result.startsWith("data:image/")) {
        reject(new Error("Please choose a valid image file."));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error("Could not load that image."));
      img.onload = () => {
        const maxWidth = 1600;
        const maxHeight = 1200;
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
