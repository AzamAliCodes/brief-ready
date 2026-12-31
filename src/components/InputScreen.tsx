"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClientTimeoutError, fetchWithTimeout } from "@/lib/api-client";
import type { ClientMediaAttachment } from "@/lib/media";
import type { AnalyseResponseType } from "@/lib/schema";
import { playSound } from "@/lib/sound";
import { AppHeader } from "./AppHeader";
import { useProject } from "./ProjectProvider";
import { RequestInput } from "./RequestInput";
import { WallpaperPicker } from "./WallpaperPicker";

export function InputScreen() {
  const router = useRouter();
  const { dispatch, announce } = useProject();
  const [draftRequest, setDraftRequest] = useState("");
  const [attachments, setAttachments] = useState<ClientMediaAttachment[]>([]);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAnalyse() {
    setIsAnalysing(true);
    setError(null);
    announce("Analysing project request…");

    try {
      const payload =
        attachments.length > 0
          ? {
              text: draftRequest,
              attachments: attachments.map(({ name, mimeType, sizeBytes, dataBase64 }) => ({
                name,
                mimeType,
                sizeBytes,
                dataBase64,
              })),
            }
          : { text: draftRequest };

      const res = await fetchWithTimeout("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json: unknown = await res.json();

      if (!res.ok) {
        const errMsg =
          (json as { error?: { message?: string } })?.error?.message ??
          "Could not analyse the request.";
        setError(errMsg);
        playSound("error");
        announce(`Error: ${errMsg}`);
        return;
      }

      const data = json as AnalyseResponseType;
      dispatch({
        type: "LOAD_PROJECT",
        project: {
          version: 1,
          requestText: data.sourceText ?? draftRequest,
          replies: [],
          points: data.points,
          questions: data.questions,
          briefOverrides: {},
        },
        isSample: false,
      });
      announce(
        `Analysis ready. Found ${data.points.length} points and ${data.questions.length} client questions.`
      );
      playSound("success");
      router.push("/review");
    } catch (err) {
      const msg =
        err instanceof ClientTimeoutError
          ? err.message
          : "Network error. Check your connection and try again.";
      setError(msg);
      playSound("error");
      announce(`Error: ${msg}`);
    } finally {
      setIsAnalysing(false);
    }
  }

  return (
    <div className="min-h-screen text-ink">
      <AppHeader />
      <RequestInput
        value={draftRequest}
        onChange={setDraftRequest}
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        onAnalyse={handleAnalyse}
        isLoading={isAnalysing}
        error={error}
      />
      <WallpaperPicker />
    </div>
  );
}
