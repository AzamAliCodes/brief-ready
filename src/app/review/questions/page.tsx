"use client";

import { QuestionList } from "@/components/QuestionList";
import { useProject } from "@/components/ProjectProvider";
import { buildClarifyUrlCompressed } from "@/lib/clarify";

export default function ReviewQuestionsPage() {
  const { state, dispatch, announce } = useProject();
  if (!state.project) return null;
  const project = state.project;

  return (
    <QuestionList
      questions={project.questions}
      onAdd={(text, priority, reason) =>
        dispatch({ type: "ADD_QUESTION", text, priority, reason })
      }
      onUpdate={(id, patch) =>
        dispatch({ type: "UPDATE_QUESTION", id, patch })
      }
      onDelete={(id) => dispatch({ type: "DELETE_QUESTION", id })}
      onSelectPoint={(id) => dispatch({ type: "SELECT_POINT", pointId: id })}
      onCopyAnnounce={announce}
      getShareUrl={() => buildClarifyUrlCompressed(project, window.location.origin)}
    />
  );
}
