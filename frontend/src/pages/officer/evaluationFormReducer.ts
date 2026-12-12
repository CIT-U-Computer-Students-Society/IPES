import type { Response } from "@/hooks/useEvaluations";

export interface EvaluationFormState {
  assignmentId: string | null;
  currentSection: number;
  answers: Record<number, string>;
  textAnswers: Record<number, string>;
  savedTextQuestionIds: number[];
  showSubmitDialog: boolean;
}

export type EvaluationFormAction =
  | { type: "HYDRATE"; assignmentId: string; responses: Response[] }
  | { type: "SET_SECTION"; section: number }
  | { type: "SET_RATING"; questionId: number; value: string }
  | { type: "SET_TEXT"; questionId: number; value: string }
  | { type: "OPEN_SUBMIT_DIALOG" }
  | { type: "CLOSE_SUBMIT_DIALOG" };

export const initialEvaluationFormState: EvaluationFormState = {
  assignmentId: null,
  currentSection: 0,
  answers: {},
  textAnswers: {},
  savedTextQuestionIds: [],
  showSubmitDialog: false,
};

export function evaluationFormReducer(
  state: EvaluationFormState,
  action: EvaluationFormAction
): EvaluationFormState {
  switch (action.type) {
    case "HYDRATE": {
      const answers: Record<number, string> = {};
      const textAnswers: Record<number, string> = {};
      const savedTextQuestionIds: number[] = [];

      action.responses.forEach((r) => {
        if (r.score_value !== null && r.score_value !== undefined) {
          answers[r.question_id] = String(r.score_value);
        }
        if (r.text !== null && r.text !== undefined && r.text !== "") {
          textAnswers[r.question_id] = r.text;
          savedTextQuestionIds.push(r.question_id);
        }
      });

      return {
        assignmentId: action.assignmentId,
        currentSection: state.assignmentId === action.assignmentId ? state.currentSection : 0,
        answers,
        textAnswers,
        savedTextQuestionIds,
        showSubmitDialog: false,
      };
    }
    case "SET_SECTION":
      return { ...state, currentSection: Math.max(0, action.section) };
    case "SET_RATING":
      return {
        ...state,
        answers: { ...state.answers, [action.questionId]: action.value },
      };
    case "SET_TEXT":
      return {
        ...state,
        textAnswers: { ...state.textAnswers, [action.questionId]: action.value },
      };
    case "OPEN_SUBMIT_DIALOG":
      return { ...state, showSubmitDialog: true };
    case "CLOSE_SUBMIT_DIALOG":
      return { ...state, showSubmitDialog: false };
    default:
      return state;
  }
}
