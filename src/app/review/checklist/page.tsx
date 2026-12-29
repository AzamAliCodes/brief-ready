"use client";

import { Checklist } from "@/components/Checklist";
import { useProject } from "@/components/ProjectProvider";

export default function ReviewChecklistPage() {
  const { state, dispatch, announce } = useProject();
  if (!state.project) return null;

  return (
    <Checklist
      project={state.project}
      onSaveOverride={(pointId, text) =>
        dispatch({ type: "SET_CHECKLIST_OVERRIDE", pointId, text })
      }
      onClearOverride={(pointId) =>
        dispatch({ type: "CLEAR_CHECKLIST_OVERRIDE", pointId })
      }
      onSelectPoint={(id) => dispatch({ type: "SELECT_POINT", pointId: id })}
      onCopyAnnounce={announce}
    />
  );
}
