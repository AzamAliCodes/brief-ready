import type { CategoryType } from "@/lib/categories";
import { briefOverrideKey, checklistOverrideKey } from "@/lib/derive";
import { applyAcceptedChange } from "@/lib/merge";
import type {
  ChangeRecordType,
  PointType,
  PriorityType,
  ProjectType,
  QuestionType,
  StatusType,
} from "@/lib/schema";

export type StatusFilter = "all" | "conflict" | StatusType;

export interface AppState {
  hydrated: boolean;
  project: ProjectType | null;
  isSample: boolean;
  statusFilter: StatusFilter;
  selectedPointId: string | null;
  pendingChanges: ChangeRecordType[];
}

export const initialAppState: AppState = {
  hydrated: false,
  project: null,
  isSample: false,
  statusFilter: "confirmed",
  selectedPointId: null,
  pendingChanges: [],
};

export type AppAction =
  | { type: "HYDRATE"; project: ProjectType | null }
  | { type: "LOAD_PROJECT"; project: ProjectType; isSample?: boolean }
  | { type: "SET_FILTER"; filter: StatusFilter }
  | { type: "SELECT_POINT"; pointId: string | null }
  | {
      type: "ADD_POINT";
      category: CategoryType;
      status: StatusType;
      statement: string;
    }
  | {
      type: "UPDATE_POINT";
      id: string;
      patch: Partial<Pick<PointType, "category" | "status" | "statement">>;
    }
  | { type: "DELETE_POINT"; id: string }
  | {
      type: "ADD_QUESTION";
      text: string;
      priority: PriorityType;
      reason: string;
    }
  | {
      type: "UPDATE_QUESTION";
      id: string;
      patch: Partial<Pick<QuestionType, "text" | "priority" | "reason">>;
    }
  | { type: "DELETE_QUESTION"; id: string }
  | { type: "SET_BRIEF_OVERRIDE"; category: CategoryType; text: string }
  | { type: "CLEAR_BRIEF_OVERRIDE"; category: CategoryType }
  | { type: "SET_CHECKLIST_OVERRIDE"; pointId: string; text: string }
  | { type: "CLEAR_CHECKLIST_OVERRIDE"; pointId: string }
  | {
      type: "APPLY_REPLY_RESULT";
      reply: string;
      points: PointType[];
      questions: QuestionType[];
      changes: ChangeRecordType[];
    }
  | { type: "ACCEPT_CHANGE"; pointId: string }
  | { type: "REJECT_CHANGE"; pointId: string }
  | { type: "DISMISS_CHANGES" }
  | { type: "RESET" };

function nextId(ids: string[], prefix: string): string {
  let max = 0;
  for (const id of ids) {
    if (id.startsWith(prefix)) {
      const n = Number.parseInt(id.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `${prefix}${max + 1}`;
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "HYDRATE":
      return {
        ...state,
        hydrated: true,
        project: action.project ?? state.project,
      };

    case "LOAD_PROJECT":
      return {
        ...state,
        hydrated: true,
        project: action.project,
        isSample: action.isSample ?? false,
        statusFilter: "confirmed",
        selectedPointId: null,
        pendingChanges: [],
      };

    case "SET_FILTER":
      return { ...state, statusFilter: action.filter };

    case "SELECT_POINT":
      return { ...state, selectedPointId: action.pointId };

    case "ADD_POINT": {
      if (!state.project) return state;
      const id = nextId(
        state.project.points.map((p) => p.id),
        "p"
      );
      const newPoint: PointType = {
        id,
        category: action.category,
        status: action.status,
        statement: action.statement.trim(),
        evidence: [],
        origin: "user",
        edited: true,
      };
      return {
        ...state,
        project: {
          ...state.project,
          points: [...state.project.points, newPoint],
        },
        selectedPointId: id,
      };
    }

    case "UPDATE_POINT": {
      if (!state.project) return state;
      return {
        ...state,
        project: {
          ...state.project,
          points: state.project.points.map((p) =>
            p.id === action.id
              ? {
                  ...p,
                  ...action.patch,
                  statement:
                    action.patch.statement !== undefined
                      ? action.patch.statement.trim()
                      : p.statement,
                  edited: true,
                }
              : p
          ),
        },
      };
    }

    case "DELETE_POINT": {
      if (!state.project) return state;
      const nextOverrides = { ...state.project.briefOverrides };
      delete nextOverrides[checklistOverrideKey(action.id)];
      return {
        ...state,
        project: {
          ...state.project,
          points: state.project.points.filter((p) => p.id !== action.id),
          questions: state.project.questions.map((q) => ({
            ...q,
            pointIds: q.pointIds.filter((pid) => pid !== action.id),
          })),
          briefOverrides: nextOverrides,
        },
        selectedPointId:
          state.selectedPointId === action.id ? null : state.selectedPointId,
      };
    }

    case "ADD_QUESTION": {
      if (!state.project) return state;
      const id = nextId(
        state.project.questions.map((q) => q.id),
        "q"
      );
      const newQuestion: QuestionType = {
        id,
        pointIds: [],
        text: action.text.trim(),
        priority: action.priority,
        reason: action.reason.trim(),
      };
      return {
        ...state,
        project: {
          ...state.project,
          questions: [...state.project.questions, newQuestion],
        },
      };
    }

    case "UPDATE_QUESTION": {
      if (!state.project) return state;
      return {
        ...state,
        project: {
          ...state.project,
          questions: state.project.questions.map((q) =>
            q.id === action.id
              ? {
                  ...q,
                  ...action.patch,
                  text:
                    action.patch.text !== undefined
                      ? action.patch.text.trim()
                      : q.text,
                  reason:
                    action.patch.reason !== undefined
                      ? action.patch.reason.trim()
                      : q.reason,
                }
              : q
          ),
        },
      };
    }

    case "DELETE_QUESTION": {
      if (!state.project) return state;
      return {
        ...state,
        project: {
          ...state.project,
          questions: state.project.questions.filter((q) => q.id !== action.id),
        },
      };
    }

    case "SET_BRIEF_OVERRIDE": {
      if (!state.project) return state;
      const key = briefOverrideKey(action.category);
      const trimmed = action.text.trim();
      const nextOverrides = { ...state.project.briefOverrides };
      if (!trimmed) {
        delete nextOverrides[key];
      } else {
        nextOverrides[key] = trimmed;
      }
      return {
        ...state,
        project: {
          ...state.project,
          briefOverrides: nextOverrides,
        },
      };
    }

    case "CLEAR_BRIEF_OVERRIDE": {
      if (!state.project) return state;
      const nextOverrides = { ...state.project.briefOverrides };
      delete nextOverrides[briefOverrideKey(action.category)];
      return {
        ...state,
        project: {
          ...state.project,
          briefOverrides: nextOverrides,
        },
      };
    }

    case "SET_CHECKLIST_OVERRIDE": {
      if (!state.project) return state;
      const key = checklistOverrideKey(action.pointId);
      const trimmed = action.text.trim();
      const nextOverrides = { ...state.project.briefOverrides };
      if (!trimmed) {
        delete nextOverrides[key];
      } else {
        nextOverrides[key] = trimmed;
      }
      return {
        ...state,
        project: {
          ...state.project,
          briefOverrides: nextOverrides,
        },
      };
    }

    case "CLEAR_CHECKLIST_OVERRIDE": {
      if (!state.project) return state;
      const nextOverrides = { ...state.project.briefOverrides };
      delete nextOverrides[checklistOverrideKey(action.pointId)];
      return {
        ...state,
        project: {
          ...state.project,
          briefOverrides: nextOverrides,
        },
      };
    }

    case "APPLY_REPLY_RESULT": {
      if (!state.project) return state;
      return {
        ...state,
        project: {
          ...state.project,
          replies: [...state.project.replies, action.reply],
          points: action.points,
          questions: action.questions,
        },
        pendingChanges: action.changes,
      };
    }

    case "ACCEPT_CHANGE": {
      if (!state.project) return state;
      const target = state.pendingChanges.find(
        (c) => c.pointId === action.pointId && c.needsAccept
      );
      if (!target) return state;
      const updatedPoints = applyAcceptedChange(state.project.points, target);
      return {
        ...state,
        project: {
          ...state.project,
          points: updatedPoints,
        },
        pendingChanges: state.pendingChanges.map((c) =>
          c.pointId === action.pointId ? { ...c, needsAccept: false } : c
        ),
      };
    }

    case "REJECT_CHANGE":
      return {
        ...state,
        pendingChanges: state.pendingChanges.filter(
          (c) => c.pointId !== action.pointId
        ),
      };

    case "DISMISS_CHANGES":
      return {
        ...state,
        pendingChanges: [],
      };

    case "RESET":
      return { ...initialAppState, hydrated: true };

    default:
      return state;
  }
}
