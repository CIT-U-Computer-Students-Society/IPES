import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  BarChart3,
  Clock,
  UserPlus,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentAuditLogs, formatAuditAction } from "@/hooks/useAudit";
import { useUnitCompletionStats, useAnalyticsSummary } from "@/hooks/useOrganizations";
import { type AuditLog } from "@/hooks/useAudit";
import { type UnitCompletionStats } from "@/hooks/useOrganizations";

type StatTone = "primary" | "warning" | "success" | "accent";

const STAT_TONE_CLASSES: Record<StatTone, { bg: string; text: string }> = {
  primary: { bg: "bg-primary/10", text: "text-primary" },
  warning: { bg: "bg-warning/10", text: "text-warning" },
  success: { bg: "bg-success/10", text: "text-success" },
  accent: { bg: "bg-accent/25", text: "text-amber-700" },
};

const VISIBLE_UNIT_LIMIT = 4;

// Compact M3 stats card component
const StatCard = ({
  label,
  value,
  change,
  icon: Icon,
  color,
  isLoading,
}: {
  label: string;
  value: string | number;
  change: string;
  icon: React.ElementType;
  color: StatTone;
  isLoading?: boolean;
}) => {
  const tone = STAT_TONE_CLASSES[color];

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg" />
          </div>
          <div className="mt-3 sm:mt-4">
            <Skeleton className="h-7 sm:h-8 w-14 mb-1.5" />
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3 w-20 mt-1" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="p-3.5 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg ${tone.bg} flex items-center justify-center shrink-0`}>
            <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${tone.text}`} />
          </div>
        </div>
        <div className="mt-3 sm:mt-4 min-w-0">
          <p className="text-2xl sm:text-3xl font-bold text-foreground tabular-nums leading-tight">
            {value}
          </p>
          <p className="text-xs sm:text-sm font-medium text-muted-foreground mt-1 truncate">
            {label}
          </p>
          <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 truncate">
            {change}
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

// Activity item component
const ActivityItem = ({ activity }: { activity: AuditLog }) => {
  const displayAction = formatAuditAction(activity.action);

  return (
    <div className="flex gap-3">
      <div className="w-2 h-2 rounded-full bg-primary mt-2 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground break-words">{displayAction}</p>
        {activity.user_name && (
          <p className="text-xs sm:text-sm text-muted-foreground truncate">{activity.user_name}</p>
        )}
        <p className="text-xs text-muted-foreground mt-0.5">
          {new Date(activity.datetime).toLocaleString()}
        </p>
      </div>
    </div>
  );
};

// Unit progress component
const UnitProgress = ({
  name,
  completed,
  isLoading,
}: {
  name: string;
  completed: number;
  isLoading?: boolean;
}) => {
  if (isLoading) {
    return (
      <div>
        <div className="flex items-center justify-between text-sm mb-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-12" />
        </div>
        <Skeleton className="h-2 w-full" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-sm mb-1.5">
        <span className="text-foreground font-medium truncate min-w-0">{name}</span>
        <span className="text-muted-foreground tabular-nums shrink-0">{completed}%</span>
      </div>
      <Progress
        value={completed}
        className="h-2"
        indicatorClassName={
          completed < 50 ? "bg-warning" : completed >= 80 ? "bg-success" : "bg-primary"
        }
      />
    </div>
  );
};

const AdminDashboard = () => {
  const [showAllUnits, setShowAllUnits] = useState(false);

  // Fetch aggregated dashboard stats instead of paging through entire org tables
  const { data: analyticsSummary, isLoading: summaryLoading } = useAnalyticsSummary();
  const { data: recentActivity, isLoading: activityLoading } = useRecentAuditLogs(undefined, 5);
  const { data: unitStats, isLoading: unitStatsLoading } = useUnitCompletionStats();

  // Derive stats from server-aggregated summary
  const totalOfficers = analyticsSummary?.total_users ?? 0;
  const activeEvaluations =
    (analyticsSummary?.pending_assignments ?? 0) +
    (analyticsSummary?.in_progress_assignments ?? 0);
  const completedEvaluations = analyticsSummary?.completed_assignments ?? 0;
  const completionRate = Math.round(analyticsSummary?.overall_completion_rate ?? 0);
  const pendingReview = analyticsSummary?.pending_accomplishments ?? 0;
  const pendingJoinRequests = analyticsSummary?.pending_join_requests ?? 0;

  // Sort units by lowest completion first so attention-needed units surface immediately
  const sortedUnitProgress = useMemo(() => {
    const mapped =
      unitStats?.map((stat: UnitCompletionStats) => ({
        id: stat.unit_id,
        name: stat.unit_name,
        completed: stat.completion_percentage,
      })) || [];
    return [...mapped].sort((a, b) => a.completed - b.completed);
  }, [unitStats]);

  const hasCollapsibleUnits = sortedUnitProgress.length > VISIBLE_UNIT_LIMIT;
  const visibleUnits =
    showAllUnits || !hasCollapsibleUnits
      ? sortedUnitProgress
      : sortedUnitProgress.slice(0, VISIBLE_UNIT_LIMIT);

  // Action-first review alerts placed directly below the page header
  const alerts = [
    ...(pendingReview > 0
      ? [
          {
            id: "pending-accomplishments",
            tone: "warning" as const,
            icon: AlertTriangle,
            message: `${pendingReview} ${
              pendingReview === 1 ? "accomplishment" : "accomplishments"
            } pending review`,
            action: "Review now",
            link: "/admin/accomplishments",
          },
        ]
      : []),
    ...(pendingJoinRequests > 0
      ? [
          {
            id: "pending-join-requests",
            tone: "accent" as const,
            icon: UserPlus,
            message: `${pendingJoinRequests} pending join ${
              pendingJoinRequests === 1 ? "request" : "requests"
            } awaiting approval`,
            action: "Review requests",
            link: "/admin/organization",
          },
        ]
      : []),
    ...(activeEvaluations > 20
      ? [
          {
            id: "active-evaluations",
            tone: "info" as const,
            icon: ClipboardList,
            message: `${activeEvaluations} active evaluations ongoing`,
            action: "View details",
            link: "/admin/assignments",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground">Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Overview of evaluation activities</p>
        </div>
      </div>

      {/* Review-First Alerts (above KPIs for immediate mobile triage) */}
      {alerts.length > 0 && (
        <div className="space-y-2.5" aria-label="Action required">
          {alerts.map((alert) => {
            const Icon = alert.icon;
            const toneStyles =
              alert.tone === "warning"
                ? "bg-warning/10 border-warning/30"
                : alert.tone === "accent"
                  ? "bg-accent/15 border-accent/40"
                  : "bg-primary/5 border-primary/20";
            const iconColor =
              alert.tone === "warning"
                ? "text-warning"
                : alert.tone === "accent"
                  ? "text-amber-700"
                  : "text-primary";

            return (
              <div
                key={alert.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl border ${toneStyles}`}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <Icon className={`w-5 h-5 mt-0.5 sm:mt-0 shrink-0 ${iconColor}`} />
                  <span className="text-sm font-medium text-foreground leading-snug break-words">
                    {alert.message}
                  </span>
                </div>
                <Link
                  to={alert.link}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-card hover:bg-card/80 border border-border px-3.5 min-h-[44px] sm:min-h-[38px] text-sm font-medium text-primary transition-colors w-full sm:w-auto shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>{alert.action}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {/* Compact M3 KPI Metric Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Total Officers"
          value={totalOfficers}
          change="Active users"
          icon={Users}
          color="primary"
          isLoading={summaryLoading}
        />
        <StatCard
          label="Active Evaluations"
          value={activeEvaluations}
          change="In progress"
          icon={ClipboardList}
          color="warning"
          isLoading={summaryLoading}
        />
        <StatCard
          label="Completion Rate"
          value={`${completionRate}%`}
          change={`${completedEvaluations} completed`}
          icon={CheckCircle2}
          color="success"
          isLoading={summaryLoading}
        />
        <StatCard
          label="Pending Review"
          value={pendingReview}
          change="Accomplishments"
          icon={AlertTriangle}
          color="accent"
          isLoading={summaryLoading}
        />
      </div>

      {/* Adaptive 2-column content starting at portrait tablet (md:) */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4 sm:gap-6">
        {/* Unit Progress */}
        <div className="md:col-span-3 bg-card rounded-xl border border-border p-4 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
            <h2 className="font-semibold text-foreground flex items-center gap-2 min-w-0">
              <BarChart3 className="w-5 h-5 text-muted-foreground shrink-0" />
              <span className="truncate">Completion by Unit</span>
            </h2>
            <Link
              to="/admin/analytics"
              className="text-sm font-medium text-primary hover:underline inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1 shrink-0"
            >
              View analytics
            </Link>
          </div>

          <div className="space-y-4 flex-1">
            {unitStatsLoading ? (
              <>
                <UnitProgress name="" completed={0} isLoading />
                <UnitProgress name="" completed={0} isLoading />
                <UnitProgress name="" completed={0} isLoading />
              </>
            ) : visibleUnits.length > 0 ? (
              visibleUnits.map((unit) => (
                <UnitProgress
                  key={unit.id ?? unit.name}
                  name={unit.name}
                  completed={unit.completed}
                />
              ))
            ) : (
              <p className="text-sm text-muted-foreground text-center py-6">
                No unit completion data available yet
              </p>
            )}
          </div>

          {hasCollapsibleUnits && !unitStatsLoading && (
            <div className="mt-4 pt-3 border-t border-border">
              <Button
                type="button"
                variant="ghost"
                className="w-full min-h-[44px] text-primary"
                onClick={() => setShowAllUnits((prev) => !prev)}
                aria-expanded={showAllUnits}
              >
                {showAllUnits ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    Show fewer units
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    Show all units ({sortedUnitProgress.length})
                  </>
                )}
              </Button>
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="md:col-span-2 bg-card rounded-xl border border-border p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4 sm:mb-5">
            <h2 className="font-semibold text-foreground flex items-center gap-2">
              <Clock className="w-5 h-5 text-muted-foreground shrink-0" />
              Recent Activity
            </h2>
          </div>

          <div className="space-y-4">
            {activityLoading ? (
              <>
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </>
            ) : recentActivity && recentActivity.length > 0 ? (
              recentActivity.slice(0, 5).map((activity) => (
                <ActivityItem key={activity.id} activity={activity} />
              ))
            ) : (
              <p className="text-sm text-muted-foreground text-center py-6">
                No recent activity
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions — Touch-friendly M3 action tiles */}
      <div className="bg-card rounded-xl border border-border p-4 sm:p-6">
        <h2 className="font-semibold text-foreground mb-3.5 sm:mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link
            to="/admin/accomplishments"
            className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-3.5 min-h-[64px] text-center text-foreground hover:bg-primary/5 hover:border-primary/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
            <span className="text-xs sm:text-sm font-medium leading-snug">
              Review Accomplishments
            </span>
          </Link>
          <Link
            to="/admin/forms"
            className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-3.5 min-h-[64px] text-center text-foreground hover:bg-primary/5 hover:border-primary/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ClipboardList className="w-5 h-5 text-primary shrink-0" />
            <span className="text-xs sm:text-sm font-medium leading-snug">Create Form</span>
          </Link>
          <Link
            to="/admin/assignments"
            className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-3.5 min-h-[64px] text-center text-foreground hover:bg-primary/5 hover:border-primary/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Users className="w-5 h-5 text-primary shrink-0" />
            <span className="text-xs sm:text-sm font-medium leading-snug">
              View Assignments
            </span>
          </Link>
          <Link
            to="/admin/analytics"
            className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-3.5 min-h-[64px] text-center text-foreground hover:bg-primary/5 hover:border-primary/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TrendingUp className="w-5 h-5 text-primary shrink-0" />
            <span className="text-xs sm:text-sm font-medium leading-snug">View Reports</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
