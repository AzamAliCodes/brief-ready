"use client";

import { useMemo } from "react";
import { FeasibilityCard } from "@/components/FeasibilityCard";
import { PointList } from "@/components/PointList";
import { useProject } from "@/components/ProjectProvider";
import { assessFeasibility } from "@/lib/feasibility";

export default function ReviewPointsPage() {
  const { state, dispatch } = useProject();
  const project = state.project;

  const feasibility = useMemo(
    () => (project ? assessFeasibility(project) : null),
    [project]
  );

  if (!project || !feasibility) return null;

  return (
    <div className="space-y-4">
      <FeasibilityCard report={feasibility} />
      <PointList
        points={project.points}
        questions={project.questions}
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
    </div>
  );
}
