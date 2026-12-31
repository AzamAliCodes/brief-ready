"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useProject } from "@/components/ProjectProvider";
import { ReplyHistory } from "@/components/ReplyHistory";
import { ReplyPanel } from "@/components/ReplyPanel";
import { ClientTimeoutError, fetchWithTimeout } from "@/lib/api-client";
import {
  CLARIFY_IMPORT_PREFIX,
  decodeReplyImportHash,
  decodeReplyImportHashAsync,
} from "@/lib/clarify";
import type { ReplyResponseType } from "@/lib/schema";
import { playSound } from "@/lib/sound";

function subscribeHash(cb: () => void): () => void {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

function getHashSnapshot(): string {
  return window.location.hash;
}

function getServerHashSnapshot(): string {
  return "";
}

export default function ReviewReplyPage() {
  const { state, dispatch, announce, activeSnapshots, restoreSnapshot } =
    useProject();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    reply: string;
    changeCount: number;
  } | null>(null);

  const rawHash = useSyncExternalStore(
    subscribeHash,
    getHashSnapshot,
    getServerHashSnapshot
  );
  const [decodedImport, setDecodedImport] = useState<{
    hash: string;
    text: string | null;
  } | null>(null);

  useEffect(() => {
    if (!rawHash.startsWith(CLARIFY_IMPORT_PREFIX)) return;
    let active = true;
    void decodeReplyImportHashAsync(rawHash).then((text) => {
      if (active) setDecodedImport({ hash: rawHash, text });
    });
    return () => {
      active = false;
    };
  }, [rawHash]);

  const importedReplyText =
    decodedImport?.hash === rawHash
      ? decodedImport.text
      : decodeReplyImportHash(rawHash);

  if (!state.project) return null;

  async function handleReply(replyText: string): Promise<boolean> {
    if (!state.project) return false;
    setIsLoading(true);
    setError(null);
    setLastResult(null);
    announce("Merging client reply…");

    try {
      const res = await fetchWithTimeout("/api/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: state.project, reply: replyText }),
      });
      const json: unknown = await res.json();

      if (!res.ok) {
        const errMsg =
          (json as { error?: { message?: string } })?.error?.message ??
          "Could not process the client reply.";
        setError(errMsg);
        playSound("error");
        announce(`Error: ${errMsg}`);
        return false;
      }

      const data = json as ReplyResponseType;
      dispatch({
        type: "APPLY_REPLY_RESULT",
        reply: replyText,
        points: data.points,
        questions: data.questions,
        changes: data.changes,
      });
      setLastResult({
        reply: replyText,
        changeCount: data.changes.length,
      });
      if (window.location.hash.startsWith(CLARIFY_IMPORT_PREFIX)) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
      announce(
        `Client reply merged with ${data.changes.length} updated or added point(s).`
      );
      playSound("success");
      return true;
    } catch (err) {
      const msg =
        err instanceof ClientTimeoutError
          ? err.message
          : "Network error while merging reply. Please try again.";
      setError(msg);
      playSound("error");
      announce(`Error: ${msg}`);
      return false;
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <ReplyPanel
        changes={state.pendingChanges}
        lastResult={lastResult}
        importedReplyText={importedReplyText}
        isLoading={isLoading}
        error={error}
        onSubmitReply={handleReply}
        onAcceptChange={(pointId) => dispatch({ type: "ACCEPT_CHANGE", pointId })}
        onRejectChange={(pointId) => dispatch({ type: "REJECT_CHANGE", pointId })}
        onDismissChanges={() => {
          dispatch({ type: "DISMISS_CHANGES" });
          setLastResult(null);
        }}
        onSelectPoint={(id) => dispatch({ type: "SELECT_POINT", pointId: id })}
      />
      <ReplyHistory
        snapshots={activeSnapshots}
        onRestore={(snapshotId) => restoreSnapshot(snapshotId)}
      />
    </div>
  );
}
