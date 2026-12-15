import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  TrendingUp,
  Calendar,
  User as UserIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  useMyPendingEvaluations,
  useMyCompletedEvaluations,
  useMyPerformance,
  type EvaluationAssignment,
} from "@/hooks/useEvaluations";
import { useMyAccomplishments } from "@/hooks/usePortfolio";
import { useCurrentUser } from "@/hooks/useUsers";

type StatColor = "warning" | "success" | "primary" | "accent";

const statColorClasses: Record<StatColor, { bg: string; text: string }> = {
  warning: { bg: "bg-warning/10", text: "text-warning" },
  success: { bg: "bg-success/10", text: "text-success" },
  primary: { bg: "bg-primary/10", text: "text-primary" },
  accent: { bg: "bg-accent/20", text: "text-foreground" },
};

const isAssignmentClosed = (evaluation: EvaluationAssignment) =>
  Boolean(
    evaluation.is_closed ??
      (evaluation.form_status !== undefined ? evaluation.form_status !== "Active" : false)
  );

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const getEvaluateeLabel = (evaluation: EvaluationAssignment) => {
  if (evaluation.evaluatee_id === evaluation.evaluator_id) {
    return "Self-Evaluation";
  }
  return evaluation.evaluatee_name || evaluation.evaluatee_email || `Officer #${evaluation.evaluatee_id}`;
};

// Compact KPI card component
const StatCard = ({
  label,
  value,
  suffix,
  icon: Icon,
  color,
  isLoading,
  badge,
}: {
  label: string;
  value: string | number;
  suffix?: string;
  icon: React.ElementType;
  color: StatColor;
  isLoading?: boolean;
  badge?: string;
}) => {
  const palette = statColorClasses[color];

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg" />
            {badge && <Skeleton className="h-5 w-16" />}
          </div>
          <div className="mt-3 sm:mt-4">
            <Skeleton className="h-7 w-14 mb-1.5" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-3.5 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg ${palette.bg} flex items-center justify-center shrink-0`}>
            <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${palette.text}`} />
          </div>
          {badge && (
            <span className="text-[11px] font-medium text-warning bg-warning/10 px-2 py-0.5 rounded-full truncate">
              {badge}
            </span>
          )}
        </div>
        <div className="mt-2.5 sm:mt-4 min-w-0">
          <p className="text-2xl sm:text-3xl font-bold text-foreground tabular-nums leading-tight">
            {value}
            {suffix && <span className="text-sm sm:text-lg font-normal text-muted-foreground">{suffix}</span>}
          </p>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-snug">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
};

// Centerpiece "Next Due" featured evaluation card
const FeaturedEvaluationCard = ({
  evaluation,
  basePath,
  now,
}: {
  evaluation: EvaluationAssignment;
  basePath: string;
  now: number;
}) => {
  const isInProgress = evaluation.status === "In Progress";
  const isSelf = evaluation.evaluatee_id === evaluation.evaluator_id;
  const isUrgent = Boolean(
    evaluation.due_date && new Date(evaluation.due_date) <= new Date(now + 3 * 24 * 60 * 60 * 1000)
  );
  const evaluateeLabel = getEvaluateeLabel(evaluation);

  return (
    <div className="bg-card rounded-xl border-2 border-primary/25 shadow-sm p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary">
            {isInProgress ? "Continue Draft" : "Next Due"}
          </span>
          {isUrgent && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-destructive/10 text-destructive">
              <AlertCircle className="w-3.5 h-3.5" />
              Due soon
            </span>
          )}
        </div>
        {evaluation.due_date && (
          <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-muted-foreground">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            Due {formatDate(evaluation.due_date)}
          </span>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <UserIcon className="w-4 h-4 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-base sm:text-lg font-semibold text-foreground truncate">
                {evaluateeLabel}
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">
                {evaluation.form_title || `Evaluation #${evaluation.id}`}
                {isSelf ? "" : " • Peer Evaluation"}
              </p>
            </div>
          </div>
        </div>

        <Link to={`${basePath}evaluations/${evaluation.id}`} className="w-full sm:w-auto shrink-0">
          <Button className="w-full sm:w-auto min-h-[44px] px-5">
            {isInProgress ? "Continue Evaluation" : "Start Evaluation"}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>
    </div>
  );
};

// Pending evaluation queue row card
const PendingEvaluationCard = ({
  evaluation,
  basePath,
  now,
}: {
  evaluation: EvaluationAssignment;
  basePath: string;
  now: number;
}) => {
  const isClosed = isAssignmentClosed(evaluation);
  const isUrgent =
    !isClosed &&
    Boolean(evaluation.due_date && new Date(evaluation.due_date) <= new Date(now + 3 * 24 * 60 * 60 * 1000));
  const evaluateeLabel = getEvaluateeLabel(evaluation);

  return (
    <div className="evaluation-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <h3 className="font-semibold text-sm sm:text-base text-foreground truncate">
            {evaluateeLabel}
          </h3>
          {isUrgent && <AlertCircle className="w-4 h-4 text-destructive shrink-0" />}
        </div>
        <p className="text-xs sm:text-sm text-muted-foreground truncate mb-2">
          {evaluation.form_title || `Evaluation #${evaluation.id}`}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant={evaluation.status === "In Progress" ? "secondary" : "outline"}>
            {isClosed ? "Closed" : evaluation.status === "In Progress" ? "In Progress" : "Pending"}
          </Badge>
          {evaluation.due_date && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              Due {formatDate(evaluation.due_date)}
            </span>
          )}
        </div>
      </div>

      <div className="w-full sm:w-auto shrink-0">
        {isClosed ? (
          <Button size="sm" variant="outline" disabled className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px]">
            Closed
          </Button>
        ) : (
          <Link to={`${basePath}evaluations/${evaluation.id}`} className="block w-full sm:w-auto">
            <Button size="sm" variant="outline" className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px]">
              {evaluation.status === "In Progress" ? "Continue" : "Start"}
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
};

// Notification item
const NotificationItem = ({
  message,
  time,
  type,
}: {
  message: string;
  time: string;
  type: "success" | "warning" | "info";
}) => (
  <div className="flex gap-3">
    <div
      className={`w-2 h-2 rounded-full mt-2 shrink-0 ${
        type === "success" ? "bg-success" : type === "warning" ? "bg-warning" : "bg-primary"
      }`}
    />
    <div className="min-w-0">
      <p className="text-sm text-foreground">{message}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{time}</p>
    </div>
  </div>
);

// Calculate days until deadline
const getDaysUntilDeadline = (dueDate: string | undefined) => {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  const now = new Date();
  return Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
};

const OfficerDashboard = () => {
  const [now] = useState(Date.now);
  const location = useLocation();
  const basePath = location.pathname.startsWith("/admin") ? "/admin/my-" : "/member/";

  // Fetch data from API
  const { data: currentUser } = useCurrentUser();
  const { data: pendingEvaluations, isLoading: pendingLoading } = useMyPendingEvaluations();
  const { data: completedEvaluations, isLoading: completedLoading } = useMyCompletedEvaluations();
  const { data: accomplishments, isLoading: accomplishmentsLoading } = useMyAccomplishments();
  const { data: performanceData, isLoading: performanceLoading } = useMyPerformance();

  // Prioritize actionable unfinished evaluations: In Progress first, then nearest due date
  const sortedPending = [...(pendingEvaluations || [])].sort((a, b) => {
    const aClosed = isAssignmentClosed(a);
    const bClosed = isAssignmentClosed(b);
    if (aClosed !== bClosed) return aClosed ? 1 : -1;

    const aInProgress = a.status === "In Progress";
    const bInProgress = b.status === "In Progress";
    if (aInProgress !== bInProgress) return aInProgress ? -1 : 1;

    const aTime = a.due_date ? new Date(a.due_date).getTime() : Infinity;
    const bTime = b.due_date ? new Date(b.due_date).getTime() : Infinity;
    if (aTime !== bTime) return aTime - bTime;
    return a.id - b.id;
  });

  const featuredEvaluation = sortedPending.find((item) => !isAssignmentClosed(item));
  const remainingEvaluations = featuredEvaluation
    ? sortedPending.filter((item) => item.id !== featuredEvaluation.id)
    : sortedPending;

  // Calculate stats
  const pendingCount = pendingEvaluations?.length || 0;
  const completedCount = completedEvaluations?.length || 0;
  const verifiedAccomplishments = accomplishments?.filter((a) => a.status === "Verified").length || 0;
  const totalAccomplishments = accomplishments?.length || 0;
  const averageRating = performanceData?.overallScore || 0;

  // Get days until nearest deadline
  const nearestDeadline = pendingEvaluations?.reduce((nearest, item) => {
    if (!item.due_date) return nearest;
    const itemDate = new Date(item.due_date).getTime();
    const nearestDate = nearest ? new Date(nearest).getTime() : Infinity;
    return itemDate < nearestDate ? item.due_date : nearest;
  }, undefined as string | undefined);

  const daysUntilDeadline = getDaysUntilDeadline(nearestDeadline);

  // Generate notifications from data
  const notifications = [
    ...(verifiedAccomplishments > 0
      ? [
          {
            id: 1,
            message: `${verifiedAccomplishments} accomplishment${verifiedAccomplishments > 1 ? "s" : ""} verified`,
            time: "Recent",
            type: "success" as const,
          },
        ]
      : []),
    ...(pendingCount > 0
      ? [
          {
            id: 2,
            message: `${pendingCount} evaluation${pendingCount > 1 ? "s" : ""} pending`,
            time: "Action needed",
            type: "warning" as const,
          },
        ]
      : []),
  ];

  const isLoading = pendingLoading || completedLoading || accomplishmentsLoading || performanceLoading;
  const greetingTime =
    new Date().getHours() < 12 ? " morning" : new Date().getHours() < 18 ? " afternoon" : " evening";

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in">
      {/* Compact welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground truncate">
            Good{greetingTime}, {currentUser?.first_name || "Officer"}!
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Here&apos;s an overview of your evaluation tasks.
          </p>
        </div>
        <Link to={`${basePath}evaluations`} className="hidden sm:inline-flex shrink-0">
          <Button className="min-h-[44px]">
            Start Evaluating
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>

      {/* Phone & compact portrait centerpiece: Next Due evaluation right under greeting */}
      <div className="md:hidden">
        {pendingLoading ? (
          <Skeleton className="h-36 w-full rounded-xl" />
        ) : featuredEvaluation ? (
          <FeaturedEvaluationCard evaluation={featuredEvaluation} basePath={basePath} now={now} />
        ) : (
          <div className="bg-card rounded-xl border border-border p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-success/10 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-success" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">You&apos;re all caught up</p>
                <p className="text-xs text-muted-foreground">No pending evaluations right now.</p>
              </div>
            </div>
            <Link to={`${basePath}results`} className="shrink-0">
              <Button variant="outline" size="sm" className="min-h-[44px]">
                Results
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Compact 2x2 KPI grid on phone/tablet, 4-column on desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Pending Evaluations"
          value={pendingCount}
          icon={ClipboardList}
          color="warning"
          isLoading={pendingLoading}
          badge={pendingCount > 0 ? "Due" : undefined}
        />
        <StatCard
          label="Completed This Term"
          value={completedCount}
          icon={CheckCircle2}
          color="success"
          isLoading={completedLoading}
        />
        <StatCard
          label="Average Rating"
          value={averageRating}
          suffix={`/${performanceData?.overallMaxScore || 5}`}
          icon={TrendingUp}
          color="primary"
          isLoading={performanceLoading}
        />
        <StatCard
          label={daysUntilDeadline !== null ? "Days Until Deadline" : "No Deadlines"}
          value={daysUntilDeadline !== null ? daysUntilDeadline : "—"}
          icon={Calendar}
          color="accent"
          isLoading={pendingLoading}
        />
      </div>

      {/* Portrait tablet (md:) & Desktop (lg:) 2-column workspace */}
      <div className="grid grid-cols-1 md:grid-cols-12 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Left column: Featured Next Due (md+) + Queue */}
        <div className="md:col-span-7 lg:col-span-2 space-y-4 sm:space-y-6 min-w-0">
          {/* Featured Next Due on tablet & desktop */}
          {!pendingLoading && featuredEvaluation && (
            <div className="hidden md:block">
              <FeaturedEvaluationCard evaluation={featuredEvaluation} basePath={basePath} now={now} />
            </div>
          )}

          {/* Pending evaluations queue */}
          <div className="bg-card rounded-xl border border-border p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-semibold text-foreground">
                {featuredEvaluation ? "Up Next in Queue" : "Pending Evaluations"}
              </h2>
              <Link
                to={`${basePath}evaluations`}
                className="text-sm text-primary hover:underline inline-flex items-center min-h-[36px] px-1 shrink-0"
              >
                View all
              </Link>
            </div>

            <div className="space-y-3">
              {isLoading ? (
                <>
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-20 w-full" />
                </>
              ) : remainingEvaluations.length > 0 ? (
                remainingEvaluations.slice(0, 5).map((evaluation) => (
                  <PendingEvaluationCard
                    key={evaluation.id}
                    evaluation={evaluation}
                    basePath={basePath}
                    now={now}
                  />
                ))
              ) : featuredEvaluation ? (
                <p className="text-sm text-muted-foreground py-3">
                  This is your only pending evaluation.{" "}
                  <Link to={`${basePath}evaluations`} className="text-primary hover:underline font-medium">
                    View all assignments
                  </Link>
                </p>
              ) : (
                <div className="text-center py-6 sm:py-8 text-muted-foreground">
                  <CheckCircle2 className="w-10 h-10 sm:w-12 sm:h-12 mx-auto mb-2.5 text-success" />
                  <p className="font-medium text-foreground">No pending evaluations!</p>
                  <p className="text-sm mt-0.5">You&apos;re all caught up.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right column: Compact Term Progress & Notifications */}
        <div className="md:col-span-5 lg:col-span-1 space-y-4 sm:space-y-6 min-w-0">
          {/* Term Progress card */}
          <div className="bg-card rounded-xl border border-border p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-semibold text-foreground">Term Progress</h2>
              <Link
                to={`${basePath}accomplishments`}
                className="text-xs font-medium text-primary hover:underline"
              >
                Portfolio
              </Link>
            </div>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between gap-2 text-sm mb-2">
                  <span className="text-muted-foreground truncate">Evaluations Completed</span>
                  <span className="font-medium text-foreground tabular-nums shrink-0">
                    {completedCount}/{completedCount + pendingCount}
                  </span>
                </div>
                <Progress
                  value={completedCount}
                  max={completedCount + pendingCount || 1}
                  className="h-2"
                />
              </div>
              <div>
                <div className="flex justify-between gap-2 text-sm mb-2">
                  <span className="text-muted-foreground truncate">Accomplishments Verified</span>
                  <span className="font-medium text-foreground tabular-nums shrink-0">
                    {verifiedAccomplishments}/{totalAccomplishments}
                  </span>
                </div>
                <Progress
                  value={verifiedAccomplishments}
                  max={totalAccomplishments || 1}
                  className="h-2"
                />
              </div>
            </div>
          </div>

          {/* Notifications card */}
          <div className="bg-card rounded-xl border border-border p-4 sm:p-6">
            <h2 className="font-semibold text-foreground mb-4">Notifications</h2>
            <div className="space-y-3.5">
              {isLoading ? (
                <>
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </>
              ) : notifications.length > 0 ? (
                notifications.map((notification) => (
                  <NotificationItem
                    key={notification.id}
                    message={notification.message}
                    time={notification.time}
                    type={notification.type}
                  />
                ))
              ) : (
                <p className="text-sm text-muted-foreground text-center py-3">
                  No new notifications
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OfficerDashboard;
