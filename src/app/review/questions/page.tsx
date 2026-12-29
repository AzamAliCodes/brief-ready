"use client";

import { QuestionList } from "@/components/QuestionList";
import { useProject } from "@/components/ProjectProvider";

export default function ReviewQuestionsPage() {
  const { state, dispatch, announce } = useProject();
  if (!state.project) return null;

  return (
    <QuestionList
      questions={state.project.questions}
      onAdd={(text, priority, reason) =>
        dispatch({ type: "ADD_QUESTION", text, priority, reason })
      }
      onUpdate={(id, patch) =>
        dispatch({ type: "UPDATE_QUESTION", id, patch })
      }
      onDelete={(id) => dispatch({ type: "DELETE_QUESTION", id })}
      onSelectPoint={(id) => dispatch({ type: "SELECT_POINT", pointId: id })}
      onCopyAnnounce={announce}
    />
  );
}
