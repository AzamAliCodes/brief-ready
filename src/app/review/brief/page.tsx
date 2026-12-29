"use client";

import { BriefEditor } from "@/components/BriefEditor";
import { useProject } from "@/components/ProjectProvider";

export default function ReviewBriefPage() {
  const { state, dispatch, announce } = useProject();
  if (!state.project) return null;

  return (
    <BriefEditor
      project={state.project}
      onSaveOverride={(category, text) =>
        dispatch({ type: "SET_BRIEF_OVERRIDE", category, text })
      }
      onClearOverride={(category) =>
        dispatch({ type: "CLEAR_BRIEF_OVERRIDE", category })
      }
      onCopyAnnounce={announce}
    />
  );
}
