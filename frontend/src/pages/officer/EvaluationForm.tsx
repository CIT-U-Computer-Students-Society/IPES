import { formatApiError } from "@/lib/api";
import { useEffect, useReducer, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Drawer } from "@mantine/core";
import {
  ArrowLeft,
  User,
  Trophy,
  Save,
  Send,
  Clock,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Building2,
  Star,
  ListChecks,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupCard } from "@/components/ui/radio-group";
import { toast as sonnerToast } from "@/lib/notifications";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  useAssignment,
  useForm,
  useFormQuestions,
  useAssignmentResponses,
  useSubmitEvaluation,
  useSaveDraftResponses,
  type Question,
} from "@/hooks/useEvaluations";
import { useEvaluateeProfile } from "@/hooks/usePortfolio";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import {
  evaluationFormReducer,
  initialEvaluationFormState,
} from "./evaluationFormReducer";

// Build discrete rating scale values from min/max bounds
const getRatingScale = (min: number | undefined, max: number | undefined) => {
  const minVal = min ?? 0;
  const maxVal = max ?? 10;
  const count = Math.max(1, maxVal - minVal + 1);

  return {
    minVal,
    maxVal,
    values: Array.from({ length: count }, (_, i) => String(minVal + i)),
  };
};

// Responsive M3 grid columns keyed to scale length (zero overflow at 360-390px)
const getRatingGridClass = (count: number) => {
  if (count <= 2) return "grid grid-cols-2 gap-1.5 sm:gap-2";
  if (count === 3) return "grid grid-cols-3 gap-1.5 sm:gap-2";
  if (count === 4) return "grid grid-cols-4 gap-1.5 sm:gap-2";
  if (count === 5) return "grid grid-cols-5 gap-1.5 sm:gap-2";
  if (count === 6) return "grid grid-cols-6 gap-1.5 sm:gap-2";
  if (count === 7) return "grid grid-cols-4 sm:grid-cols-7 gap-1.5";
  if (count === 8) return "grid grid-cols-4 sm:grid-cols-8 gap-1.5";
  if (count === 9) return "grid grid-cols-5 sm:grid-cols-9 gap-1.5";
  if (count === 10) return "grid grid-cols-5 sm:grid-cols-10 gap-1.5";
  return "grid grid-cols-6 sm:grid-cols-11 gap-1.5";
};

const EvaluationForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith("/admin") ? "/admin/my-" : "/member/";
  const { id } = useParams();
  const toast = ({ title, description, variant }: { title: string; description?: string; variant?: string }) => {
    if (variant === "destructive") {
      sonnerToast.error(title, { description });
    } else {
      sonnerToast.success(title, { description });
    }
  };
  const { activeOrganizationId } = useOrganizationState();

  const [accomplishmentsExpanded, setAccomplishmentsExpanded] = useState(true);
  const [inlineAccomplishmentsOpen, setInlineAccomplishmentsOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);

  // API Hooks
  const { data: assignment, isLoading: aLoading, error: aError } = useAssignment(Number(id));
  const { data: form } = useForm(assignment?.form_id || 0);
  const { data: questions, isLoading: qLoading, error: qError } = useFormQuestions(assignment?.form_id || 0);
  const { data: responses, isLoading: rLoading, error: rError } = useAssignmentResponses(Number(id));

  const isSelfEval = assignment ? assignment.evaluatee_id === assignment.evaluator_id : false;
  const { data: evaluateeProfile, isLoading: profileLoading } = useEvaluateeProfile(
    assignment && !isSelfEval ? assignment.evaluatee_id : undefined,
    activeOrganizationId ?? undefined
  );

  const submitMutation = useSubmitEvaluation();
  const draftMutation = useSaveDraftResponses();

  const [state, dispatch] = useReducer(evaluationFormReducer, initialEvaluationFormState);

  useEffect(() => {
    if (id && responses && questions && state.assignmentId !== id) {
      dispatch({ type: "HYDRATE", assignmentId: id, responses });
    }
  }, [id, responses, questions, state.assignmentId]);

  // Check error states BEFORE the loading / missing-data fallback so errors are reachable.
  if (aError || qError || rError) {
    return (
      <div className="max-w-3xl mx-auto p-6 sm:p-12 text-center text-destructive">
        <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
        <h2 className="text-xl font-bold">Error</h2>
        <p className="mt-1 text-sm sm:text-base">
          Could not load this evaluation. It may not exist or you don&apos;t have access.
        </p>
        <Button
          onClick={() => navigate(`${basePath}evaluations`)}
          className="mt-6 min-h-[44px]"
          variant="outline"
        >
          Return to My Evaluations
        </Button>
      </div>
    );
  }

  if (aLoading || qLoading || rLoading || !assignment || !questions) {
    return (
      <div className="max-w-3xl mx-auto p-6 sm:p-12 text-center text-muted-foreground animate-pulse">
        Loading evaluation data...
      </div>
    );
  }

  const isCompleted = assignment.status === "Completed";
  const isCancelled = assignment.status === "Cancelled";
  const isClosed = Boolean(
    assignment.is_closed ??
      ((assignment.form_status && assignment.form_status !== "Active") ||
        (form && (form.status !== "Active" || form.is_deleted)))
  );
  const isReadOnly = isCompleted || isClosed || isCancelled;

  const sections = [
    { name: "Evaluatee Info", questions: [] as Question[] },
    { name: "Evaluation Questions", questions },
  ];

  const isQuestionAnswered = (q: Question) => {
    if (q.input_type === "rating" || q.input_type === "number" || q.input_type === "dropdown") {
      return state.answers[q.id] !== undefined && state.answers[q.id] !== "";
    }
    return Boolean(state.textAnswers[q.id]?.trim());
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const totalQuestions = questions.length;
  const unansweredQuestions = questions.filter((q) => !isQuestionAnswered(q));
  const progressPercentage = totalQuestions === 0 ? 0 : Math.min(100, (answeredCount / totalQuestions) * 100);
  const evaluateeDisplayName =
    evaluateeProfile?.evaluatee_name || assignment.evaluatee_name || `User #${assignment.evaluatee_id}`;
  const accomplishmentsList = evaluateeProfile?.accomplishments || [];

  const jumpToQuestion = (questionId: number) => {
    setOverviewOpen(false);
    if (state.currentSection !== 1) {
      dispatch({ type: "SET_SECTION", section: 1 });
    }
    requestAnimationFrame(() => {
      document.getElementById(`question-${questionId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const handleJumpToNextUnanswered = () => {
    const target = unansweredQuestions[0];
    if (target) {
      jumpToQuestion(target.id);
    }
  };

  const handleRatingChange = (questionId: number, value: string) => {
    if (isReadOnly) return;
    dispatch({ type: "SET_RATING", questionId, value });
  };

  const handleTextChange = (questionId: number, value: string) => {
    if (isReadOnly) return;
    dispatch({ type: "SET_TEXT", questionId, value });
  };

  const formatPayload = () => {
    return questions
      .map((q) => {
        const resp: { question_id: number; score_value?: number; text?: string } = { question_id: q.id };
        if (state.answers[q.id] !== undefined && state.answers[q.id] !== "") {
          resp.score_value = Number(state.answers[q.id]);
        }
        const textValue = state.textAnswers[q.id];
        if (textValue !== undefined && textValue !== "") {
          resp.text = textValue;
        } else if (state.savedTextQuestionIds.includes(q.id) && textValue === "") {
          // Explicitly send empty text so previously saved optional text responses clear.
          resp.text = "";
        }
        return resp;
      })
      .filter((r) => r.score_value !== undefined || r.text !== undefined);
  };

  const handleSaveDraft = async () => {
    if (isReadOnly) return;
    try {
      await draftMutation.mutateAsync({
        assignment_id: Number(id),
        responses: formatPayload(),
      });
      toast({
        title: "Draft Saved",
        description: "Your recent answers have been saved securely.",
      });
    } catch (err) {
      toast({
        title: "Error Saving Draft",
        description: formatApiError(err),
        variant: "destructive",
      });
    }
  };

  const handleSubmit = async () => {
    if (isReadOnly || submitMutation.isPending) return;
    // Front-end requirement checks before hitting the API
    const missingRequired = questions.find((q) => {
      if (q.is_required) {
        const hasScore = state.answers[q.id] !== undefined && state.answers[q.id] !== "";
        const hasText = Boolean(state.textAnswers[q.id] && state.textAnswers[q.id].trim() !== "");

        if (q.input_type === "rating" || q.input_type === "number" || q.input_type === "dropdown") {
          return !hasScore;
        }
        return !hasText;
      }
      return false;
    });

    if (missingRequired) {
      dispatch({ type: "CLOSE_SUBMIT_DIALOG" });
      toast({
        title: "Missing Required Fields",
        description: `Please answer question #${missingRequired.order}: "${missingRequired.text}"`,
        variant: "destructive",
      });
      jumpToQuestion(missingRequired.id);
      return;
    }

    try {
      await submitMutation.mutateAsync({
        id: Number(id),
        data: { responses: formatPayload() },
      });

      toast({
        title: "Evaluation Submitted",
        description: "Thank you for completing this peer evaluation.",
      });
      dispatch({ type: "CLOSE_SUBMIT_DIALOG" });
      navigate(`${basePath}evaluations`);
    } catch (err) {
      toast({
        title: "Submission Error",
        description: formatApiError(err),
        variant: "destructive",
      });
    }
  };

  // Collapsible peer accomplishments list — natural flow, no trapped inner scroll box
  const renderAccomplishmentsPanel = (expanded: boolean, onToggle: () => void, headingLabel = "Verified Accomplishments") => (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] text-left hover:bg-muted/40 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Trophy className="w-4 h-4 text-primary shrink-0" />
          <h4 className="font-medium text-foreground text-sm truncate">{headingLabel}</h4>
          {!profileLoading && (
            <Badge variant="secondary" className="text-xs tabular-nums shrink-0">
              {accomplishmentsList.length}
            </Badge>
          )}
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-border divide-y divide-border">
          {profileLoading ? (
            <div className="p-4 space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          ) : accomplishmentsList.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              <Star className="w-6 h-6 mx-auto mb-2 opacity-30" />
              No accomplishments yet
            </div>
          ) : (
            accomplishmentsList.map((acc) => (
              <div key={acc.id} className="px-4 py-3 space-y-1.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-medium text-foreground break-words flex-1 min-w-0">
                    {acc.title}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="secondary" className="text-xs capitalize">
                      {acc.type}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(acc.date_completed).toLocaleDateString("en-US", {
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>
                {acc.description && (
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed break-words">
                    {acc.description}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );

  const renderSection = () => {
    if (state.currentSection === 0) {
      if (isSelfEval) {
        return (
          <div className="space-y-5">
            <div className="bg-muted/50 rounded-xl p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <User className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-semibold text-foreground break-words">
                  {assignment.evaluatee_name || `User #${assignment.evaluatee_id}`}
                </h3>
                <Badge variant="secondary" className="mt-1">
                  Self-Evaluation
                </Badge>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  You are evaluating <strong>yourself</strong> for the{" "}
                  <strong>{assignment.form_title}</strong> module.
                </p>
              </div>
            </div>
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
              <p className="text-sm text-foreground leading-relaxed">
                <strong>Reminder:</strong> Be objective and honest when rating your own performance.
              </p>
            </div>
          </div>
        );
      }

      return (
        <div className="space-y-5">
          {/* Identity card */}
          <div className="bg-muted/50 rounded-xl p-4 sm:p-5">
            <div className="flex items-start gap-3.5 sm:gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <User className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                {profileLoading ? (
                  <>
                    <Skeleton className="h-6 w-48 mb-2" />
                    <Skeleton className="h-4 w-32" />
                  </>
                ) : (
                  <>
                    <h3 className="text-base sm:text-lg font-semibold text-foreground break-words">
                      {evaluateeDisplayName}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      {evaluateeProfile?.unit_name && (
                        <span className="flex items-center gap-1 text-xs sm:text-sm text-muted-foreground">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          {evaluateeProfile.unit_name}
                        </span>
                      )}
                      {evaluateeProfile?.position_name && (
                        <Badge variant="outline" className="text-xs">
                          {evaluateeProfile.position_name}
                        </Badge>
                      )}
                    </div>
                  </>
                )}
                <p className="text-xs sm:text-sm text-muted-foreground mt-2 leading-relaxed">
                  You are evaluating this peer for the <strong>{assignment.form_title}</strong> module.
                </p>
              </div>
            </div>
          </div>

          {/* Collapsible Peer Accomplishments */}
          {renderAccomplishmentsPanel(
            accomplishmentsExpanded,
            () => setAccomplishmentsExpanded((prev) => !prev),
            "Accomplishments"
          )}

          {/* Reminder */}
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
            <p className="text-sm text-foreground leading-relaxed">
              <strong>Reminder:</strong> Please evaluate objectively based on the officer&apos;s performance.
              Your feedback helps improve our organization.
            </p>
          </div>
        </div>
      );
    }

    const sectionQuestions = sections[state.currentSection].questions;
    return (
      <div className="space-y-5 sm:space-y-6">
        {/* Inline collapsible peer accomplishments reference during continuous review */}
        {!isSelfEval && (
          <div className="mb-2">
            {renderAccomplishmentsPanel(
              inlineAccomplishmentsOpen,
              () => setInlineAccomplishmentsOpen((prev) => !prev),
              `Reference: ${evaluateeDisplayName}'s Accomplishments`
            )}
          </div>
        )}

        {sectionQuestions.map((q) => {
          const answered = isQuestionAnswered(q);
          const isNumericScale = q.input_type === "rating" || q.input_type === "number";
          const scale = isNumericScale ? getRatingScale(q.min_value, q.max_value) : null;

          return (
            <div
              key={q.id}
              id={`question-${q.id}`}
              className="scroll-mt-36 sm:scroll-mt-40 rounded-xl border border-border/80 bg-background/40 p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-sm sm:text-base text-foreground leading-snug break-words">
                  <span className="text-primary font-semibold mr-1.5 tabular-nums">{q.order}.</span>
                  {q.text}
                  {q.is_required && <span className="text-destructive ml-1">*</span>}
                </p>
                <span
                  aria-label={answered ? "Answered" : "Unanswered"}
                  className="shrink-0 mt-0.5"
                >
                  {answered ? (
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  ) : (
                    <Circle className="w-4 h-4 text-muted-foreground/40" />
                  )}
                </span>
              </div>

              {isNumericScale && scale ? (
                <div>
                  <RadioGroup
                    aria-label={q.text}
                    value={state.answers[q.id] || ""}
                    onValueChange={(value) => handleRatingChange(q.id, value)}
                    className={getRatingGridClass(scale.values.length)}
                    disabled={isReadOnly}
                  >
                    {scale.values.map((val) => (
                      <RadioGroupCard
                        key={val}
                        value={val}
                        id={`q${q.id}-${val}`}
                        className="min-h-[44px] sm:min-h-[48px] w-full min-w-0 px-1 py-2 text-center"
                        disabled={isReadOnly}
                      >
                        <span className="text-sm sm:text-base font-semibold tabular-nums leading-none">
                          {val}
                        </span>
                      </RadioGroupCard>
                    ))}
                  </RadioGroup>
                  <div className="flex items-center justify-between text-xs text-muted-foreground mt-1.5 px-0.5">
                    <span>{scale.minVal} — Poor</span>
                    <span>{scale.maxVal} — Excellent</span>
                  </div>
                </div>
              ) : (
                <Textarea
                  value={state.textAnswers[q.id] || ""}
                  onChange={(e) => handleTextChange(q.id, e.target.value)}
                  placeholder="Elaborate here..."
                  className="min-h-[112px] text-base sm:text-sm"
                  disabled={isReadOnly}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-5 pb-4 animate-fade-in">
      {/* Header */}
      <div>
        <button
          type="button"
          onClick={() => navigate(`${basePath}evaluations`)}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground min-h-[40px] -ml-1 px-1 mb-1"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to evaluations
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg sm:text-xl font-semibold text-foreground break-words">
            {assignment.form_title}
          </h1>
          {isCompleted && (
            <span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded border border-green-200 uppercase tracking-wider font-bold shrink-0">
              Completed
            </span>
          )}
          {!isCompleted && isClosed && (
            <span className="bg-muted text-muted-foreground text-xs px-2 py-0.5 rounded border border-border uppercase tracking-wider font-bold shrink-0">
              Closed
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-muted-foreground mt-1.5">
          <span className="font-medium text-foreground/80">
            {isSelfEval ? "Self-Evaluation" : evaluateeDisplayName}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            {form?.end_date
              ? `Due ${new Date(form.end_date).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}`
              : "No specific deadline"}
          </span>
        </div>
      </div>

      {/* Compact Sticky Progress Header */}
      <div className="sticky top-14 sm:top-16 lg:top-2 z-20 bg-card/95 backdrop-blur rounded-xl border border-border p-3 sm:p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-muted-foreground shrink-0">Progress</span>
            <span className="font-semibold text-foreground tabular-nums">
              {answeredCount}/{totalQuestions} answered
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unansweredQuestions.length > 0 && !isReadOnly && (
              <button
                type="button"
                onClick={handleJumpToNextUnanswered}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:bg-primary/10 px-2.5 py-1.5 rounded-lg min-h-[36px] transition-colors"
              >
                Next unanswered
              </button>
            )}
            {totalQuestions > 0 && (
              <button
                type="button"
                onClick={() => setOverviewOpen(true)}
                aria-label="Open question overview"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted px-2.5 py-1.5 rounded-lg min-h-[36px] transition-colors border border-border/70"
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Overview</span>
              </button>
            )}
          </div>
        </div>

        <Progress
          value={progressPercentage}
          className="h-2"
          indicatorClassName={
            progressPercentage < 50
              ? "bg-warning"
              : progressPercentage >= 80
              ? "bg-success"
              : "bg-primary"
          }
        />

        {/* Section switcher pills */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          {sections.map((section, index) => (
            <button
              type="button"
              key={index}
              onClick={() => dispatch({ type: "SET_SECTION", section: index })}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap min-h-[36px] transition-colors shrink-0 ${
                state.currentSection === index
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {section.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Card */}
      <div className="bg-card rounded-xl border border-border p-4 sm:p-6">
        <h2 className="text-base sm:text-lg font-semibold text-foreground mb-4 sm:mb-5">
          {sections[state.currentSection].name}
        </h2>
        {renderSection()}
      </div>

      {/* Sticky Bottom Action Bar (safe-area aware, clears mobile bottom nav) */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:bottom-3 z-30 bg-card/95 backdrop-blur border border-border rounded-xl shadow-md p-2.5 sm:p-3">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            onClick={() =>
              dispatch({ type: "SET_SECTION", section: Math.max(0, state.currentSection - 1) })
            }
            disabled={state.currentSection === 0}
            className="min-h-[44px] px-3 sm:px-4"
          >
            Previous
          </Button>

          <div className="flex items-center gap-2">
            {!isReadOnly && (
              <Button
                variant="outline"
                onClick={handleSaveDraft}
                disabled={draftMutation.isPending}
                className="min-h-[44px] px-3 sm:px-4"
              >
                <Save className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {draftMutation.isPending ? "Saving..." : "Save Draft"}
                </span>
                <span className="sm:hidden">
                  {draftMutation.isPending ? "..." : "Draft"}
                </span>
              </Button>
            )}

            {state.currentSection === sections.length - 1 ? (
              !isReadOnly && (
                <Button
                  onClick={() => dispatch({ type: "OPEN_SUBMIT_DIALOG" })}
                  disabled={submitMutation.isPending}
                  className="min-h-[44px] px-4 sm:px-5"
                >
                  <Send className="w-4 h-4" />
                  Submit
                </Button>
              )
            ) : (
              <Button
                onClick={() => dispatch({ type: "SET_SECTION", section: state.currentSection + 1 })}
                className="min-h-[44px] px-4 sm:px-5"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Question Overview Drawer */}
      <Drawer
        opened={overviewOpen}
        onClose={() => setOverviewOpen(false)}
        position="bottom"
        size="auto"
        radius="lg"
        title={
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-primary" />
            <span className="font-semibold text-sm sm:text-base">
              Question Overview ({answeredCount}/{totalQuestions})
            </span>
          </div>
        }
        styles={{
          content: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, maxHeight: "75dvh" },
          body: { paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))" },
        }}
      >
        <div className="space-y-1.5 max-h-[55dvh] overflow-y-auto pt-1">
          {questions.map((q) => {
            const answered = isQuestionAnswered(q);
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => jumpToQuestion(q.id)}
                className="w-full flex items-start gap-3 p-3 rounded-xl text-left hover:bg-muted transition-colors min-h-[48px] border border-transparent hover:border-border"
              >
                {answered ? (
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground line-clamp-2">
                    <span className="font-semibold mr-1 tabular-nums">{q.order}.</span>
                    {q.text}
                    {q.is_required && <span className="text-destructive ml-1">*</span>}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {answered ? "Answered" : q.is_required ? "Required — unanswered" : "Optional — unanswered"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </Drawer>

      {/* Submit confirmation dialog */}
      <Dialog
        open={state.showSubmitDialog}
        onOpenChange={(open) => {
          if (open) dispatch({ type: "OPEN_SUBMIT_DIALOG" });
          else if (!submitMutation.isPending) dispatch({ type: "CLOSE_SUBMIT_DIALOG" });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Evaluation?</DialogTitle>
            <DialogDescription>
              You&apos;ve answered {answeredCount} out of {totalQuestions} questions.
              Once submitted, you won&apos;t be able to edit your responses.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => dispatch({ type: "CLOSE_SUBMIT_DIALOG" })}
              disabled={submitMutation.isPending}
              className="min-h-[44px] w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
              className="min-h-[44px] w-full sm:w-auto"
            >
              {submitMutation.isPending ? "Submitting..." : "Confirm Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EvaluationForm;
