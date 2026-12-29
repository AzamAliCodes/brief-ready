"use client";

import { PointList } from "@/components/PointList";
import { useProject } from "@/components/ProjectProvider";

export default function ReviewPointsPage() {
  const { state, dispatch } = useProject();
  if (!state.project) return null;

  return (
    <PointList
      points={state.project.points}
      questions={state.project.questions}
      statusFilter={state.statusFilter}
      selectedPointId={state.selectedPointId}
      onFilterChange={(filter) => dispatch({ type: "SET_FILTER", filter })}
      onSelectPoint={(id) => dispatch({ type: "SELECT_POINT", pointId: id })}
      onAddPoint={(category, status, statement) =>
        dispatch({ type: "ADD_POINT", category, status, statement })
      }
      onUpdatePoint={(id, patch) =>
        dispatch({ type: "UPDATE_POINT", id, patch })
      }
      onDeletePoint={(id) => dispatch({ type: "DELETE_POINT", id })}
    />
  );
}
