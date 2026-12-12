import type { EvaluationForm } from "@/hooks/useEvaluations";

export type FormBuilderModal =
  | { kind: "idle" }
  | { kind: "create"; title: string; description: string }
  | { kind: "activateConfirm" }
  | { kind: "activateWarning" }
  | { kind: "saveWarning" }
  | { kind: "deactivate" }
  | { kind: "release"; form: EvaluationForm }
  | { kind: "delete"; form: EvaluationForm }
  | { kind: "duplicate"; form: EvaluationForm };

export type FormBuilderModalAction =
  | { type: "CLOSE" }
  | { type: "OPEN_CREATE" }
  | { type: "SET_CREATE_FIELD"; field: "title" | "description"; value: string }
  | { type: "OPEN_ACTIVATE_CONFIRM" }
  | { type: "OPEN_ACTIVATE_WARNING" }
  | { type: "OPEN_SAVE_WARNING" }
  | { type: "OPEN_DEACTIVATE" }
  | { type: "OPEN_RELEASE"; form: EvaluationForm }
  | { type: "OPEN_DELETE"; form: EvaluationForm }
  | { type: "OPEN_DUPLICATE"; form: EvaluationForm };

export const initialFormBuilderModal: FormBuilderModal = { kind: "idle" };

export function formBuilderModalReducer(
  state: FormBuilderModal,
  action: FormBuilderModalAction
): FormBuilderModal {
  switch (action.type) {
    case "CLOSE":
      return { kind: "idle" };
    case "OPEN_CREATE":
      return { kind: "create", title: "", description: "" };
    case "SET_CREATE_FIELD":
      if (state.kind !== "create") return state;
      return { ...state, [action.field]: action.value };
    case "OPEN_ACTIVATE_CONFIRM":
      return { kind: "activateConfirm" };
    case "OPEN_ACTIVATE_WARNING":
      return { kind: "activateWarning" };
    case "OPEN_SAVE_WARNING":
      return { kind: "saveWarning" };
    case "OPEN_DEACTIVATE":
      return { kind: "deactivate" };
    case "OPEN_RELEASE":
      return { kind: "release", form: action.form };
    case "OPEN_DELETE":
      return { kind: "delete", form: action.form };
    case "OPEN_DUPLICATE":
      return { kind: "duplicate", form: action.form };
    default:
      return state;
  }
}
