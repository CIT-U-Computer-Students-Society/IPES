import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { useState } from "react";
import { useMediaQuery } from "@mantine/hooks";
import { BarChart3, Users, MessageSquare, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useMyPerformance } from "@/hooks/useEvaluations";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const OfficerResults = () => {
  const [selectedFormId, setSelectedFormId] = useState<string>("latest");
  const isCompactHistory = useMediaQuery("(max-width: 767px)", false);
  const { data: performanceData, isLoading, error } = useMyPerformance(
    selectedFormId === "latest" ? undefined : parseInt(selectedFormId, 10)
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <IpesSpinner className="w-8 h-8" />
      </div>
    );
  }

  if (error || !performanceData) {
    return (
      <div className="flex items-center justify-center h-64 px-4 text-center text-destructive">
        Error loading results data. Please try again later.
      </div>
    );
  }

  const {
    overallScore,
    overallMaxScore,
    categoryScores,
    feedbackComments,
    evaluationHistory,
    available_forms,
    evaluatorCount,
    selectedFormId: backendSelectedId,
  } = performanceData;

  if (available_forms.length === 0) {
    return (
      <div className="space-y-5 sm:space-y-6 animate-fade-in">
        <div className="page-header mb-0">
          <h1 className="page-title">My Evaluation Results</h1>
          <p className="page-description">View your performance feedback and scores</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-6 sm:p-10 text-center">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
            <BarChart3 className="w-7 h-7 sm:w-8 sm:h-8 text-muted-foreground" />
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-foreground mb-2">
            No Results Released Yet
          </h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
            Once evaluation results are released by your administrator, you&apos;ll be able to view
            your performance metrics and feedback here.
          </p>
        </div>
      </div>
    );
  }

  const maxScore = overallMaxScore || 5;
  const currentForm = available_forms.find((f) => f.id === backendSelectedId);
  const overallPercent = maxScore > 0 ? Math.min(100, (overallScore / maxScore) * 100) : 0;

  const scrollToFeedback = () => {
    document.getElementById("feedback-highlights")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in">
      {/* Header + responsive period selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="page-header mb-0 min-w-0">
          <h1 className="page-title">My Evaluation Results</h1>
          <p className="page-description">View your performance feedback and scores</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto sm:min-w-[240px]">
          <span className="text-xs sm:text-sm font-medium text-muted-foreground whitespace-nowrap">
            Period:
          </span>
          <Select
            value={selectedFormId}
            onValueChange={setSelectedFormId}
            classNames={{ input: "min-h-[44px] text-sm" }}
          >
            <SelectTrigger className="w-full" aria-label="Select evaluation period">
              <SelectValue placeholder="Select period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">Latest Period</SelectItem>
              {available_forms.map((form) => (
                <SelectItem key={form.id} value={form.id.toString()}>
                  {form.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Compact Score Hero Card */}
      <div className="bg-card rounded-xl border border-border p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 text-muted-foreground mb-1.5">
              <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="text-xs sm:text-sm font-medium">Overall Performance Score</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl sm:text-5xl font-bold text-foreground tabular-nums">
                {overallScore}
              </span>
              <span className="text-xl sm:text-2xl text-muted-foreground tabular-nums">
                / {maxScore}
              </span>
            </div>
            <Progress value={overallPercent} className="h-2 mt-3 max-w-md" />
            <p className="text-xs sm:text-sm text-muted-foreground mt-2 break-words">
              Based on evaluations from{" "}
              <span className="font-medium text-foreground">
                {currentForm?.title || "Unknown Period"}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between md:justify-end gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-border">
            <div className="flex items-center gap-2.5 bg-muted/50 rounded-xl px-3.5 py-2.5">
              <div className="flex items-center justify-center w-9 h-9 rounded-full bg-primary/10 shrink-0">
                <Users className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-base font-semibold text-foreground tabular-nums leading-tight">
                  {evaluatorCount}
                </p>
                <p className="text-xs text-muted-foreground">
                  {evaluatorCount === 1 ? "evaluator" : "evaluators"}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={scrollToFeedback}
              className="min-h-[44px] flex-1 sm:flex-initial"
            >
              <MessageSquare className="w-4 h-4" />
              <span>
                Feedback{feedbackComments?.length ? ` (${feedbackComments.length})` : ""}
              </span>
              <ArrowDown className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Category Scores & Anonymous Feedback — 2 columns starting on portrait tablet (md:) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Category Breakdown */}
        <div className="bg-card rounded-xl border border-border p-4 sm:p-6 min-w-0">
          <h2 className="font-semibold text-foreground mb-4 sm:mb-5">Score by Category</h2>
          <div className="space-y-4 sm:space-y-5">
            {categoryScores.length > 0 ? (
              categoryScores.map((category) => (
                <div key={category.name}>
                  <div className="flex items-start justify-between gap-3 text-sm mb-2">
                    <span className="text-foreground font-medium min-w-0 break-words leading-snug">
                      {category.name}
                    </span>
                    <span className="text-muted-foreground font-medium shrink-0 tabular-nums">
                      {category.score}/{category.maxScore}
                    </span>
                  </div>
                  <Progress
                    value={category.maxScore > 0 ? (category.score / category.maxScore) * 100 : 0}
                    className="h-2"
                  />
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground italic py-6 text-center">
                No category scores available for this period.
              </p>
            )}
          </div>
        </div>

        {/* Feedback Comments */}
        <div
          id="feedback-highlights"
          className="scroll-mt-20 bg-card rounded-xl border border-border p-4 sm:p-6 min-w-0"
        >
          <div className="flex items-center justify-between gap-2 mb-4 sm:mb-5">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-5 h-5 text-muted-foreground shrink-0" />
              <h2 className="font-semibold text-foreground truncate">Feedback Highlights</h2>
            </div>
            {feedbackComments && feedbackComments.length > 0 && (
              <Badge variant="secondary" className="tabular-nums shrink-0">
                {feedbackComments.length}
              </Badge>
            )}
          </div>
          <div className="space-y-3 sm:space-y-4">
            {feedbackComments && feedbackComments.length > 0 ? (
              feedbackComments.map((comment) => (
                <div
                  key={comment.id}
                  className={`p-3.5 sm:p-4 rounded-lg border ${
                    comment.type === "positive"
                      ? "bg-success/5 border-success/20"
                      : comment.type === "constructive"
                      ? "bg-warning/5 border-warning/20"
                      : "bg-muted/30 border-border"
                  }`}
                >
                  <p className="text-sm text-foreground leading-relaxed break-words">
                    {comment.text}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground italic py-6 text-center">
                No feedback comments available for this period.
              </p>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            * Comments are anonymized for fairness
          </p>
        </div>
      </div>

      {/* Evaluation History — stacked cards on < md, clean table on >= md */}
      {evaluationHistory.length > 0 && (
        <div className="bg-card rounded-xl border border-border p-4 sm:p-6">
          <h2 className="font-semibold text-foreground mb-4 sm:mb-5">Evaluation History</h2>

          {isCompactHistory ? (
            <div className="space-y-3">
              {evaluationHistory.map((item) => {
                const periodMax = (item as { maxScore?: number }).maxScore ?? maxScore;
                const isViewing = item.period === currentForm?.title;

                return (
                  <div
                    key={item.period}
                    className="rounded-lg border border-border bg-background/50 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground break-words min-w-0">
                        {item.period}
                      </p>
                      {isViewing ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-success/10 text-success shrink-0">
                          Viewing
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground shrink-0">
                          Released
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs sm:text-sm text-muted-foreground">
                      <span className="font-semibold text-foreground tabular-nums">
                        {item.score}/{periodMax}
                      </span>
                      <span className="tabular-nums">
                        {item.evaluators} {item.evaluators === 1 ? "person" : "people"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Period
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Score
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Evaluators
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {evaluationHistory.map((item) => {
                    const periodMax = (item as { maxScore?: number }).maxScore ?? maxScore;
                    return (
                      <tr key={item.period} className="border-b border-border last:border-0">
                        <td className="py-3 px-4 text-sm text-foreground font-medium">
                          {item.period}
                        </td>
                        <td className="py-3 px-4 text-sm text-foreground tabular-nums">
                          {item.score}/{periodMax}
                        </td>
                        <td className="py-3 px-4 text-sm text-muted-foreground tabular-nums">
                          {item.evaluators} {item.evaluators === 1 ? "person" : "people"}
                        </td>
                        <td className="py-3 px-4">
                          {item.period === currentForm?.title ? (
                            <span className="text-success text-sm font-medium">Viewing</span>
                          ) : (
                            <span className="text-muted-foreground text-sm">Released</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="bg-muted/50 rounded-xl p-4">
        <p className="text-xs sm:text-sm text-muted-foreground text-center leading-relaxed">
          Evaluation results are confidential and intended for personal improvement. For concerns,
          please contact your organization administrator.
        </p>
      </div>
    </div>
  );
};

export default OfficerResults;
