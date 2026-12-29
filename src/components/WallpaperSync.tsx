"use client";

import { useEffect } from "react";
import { applyWallpaperToDocument, loadSavedWallpaper } from "@/lib/wallpaper";

/** Restores the user's saved wallpaper on any route load or refresh. */
export function WallpaperSync() {
  useEffect(() => {
    applyWallpaperToDocument(loadSavedWallpaper());
  }, []);

  return null;
}
