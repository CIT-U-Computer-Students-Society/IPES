import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Clock, CheckCircle2, AlertCircle, Search, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMyPendingEvaluations, useAssignments, type EvaluationAssignment } from "@/hooks/useEvaluations";
import { useCurrentUser } from "@/hooks/useUsers";

type SortOption = "due-soon" | "due-late" | "name-asc" | "form-asc";

// Helper to format status
const getStatusInfo = (status: string, isClosed: boolean = false) => {
  if (isClosed && status.toLowerCase() !== "completed" && status.toLowerCase() !== "submitted") {
    return { label: "Closed", className: "bg-gray-100 text-gray-800" };
  }
  switch (status.toLowerCase()) {
    case "pending":
      return { label: "Not Started", className: "bg-yellow-100 text-yellow-800" };
    case "in progress":
      return { label: "In Progress", className: "bg-blue-100 text-blue-800" };
    case "completed":
      return { label: "Completed", className: "bg-green-100 text-green-800" };
    case "submitted":
      return { label: "Submitted", className: "bg-green-100 text-green-800" };
    case "reviewed":
      return { label: "Reviewed", className: "bg-purple-100 text-purple-800" };
    case "cancelled":
      return { label: "Cancelled", className: "bg-gray-100 text-gray-800" };
    default:
      return { label: status, className: "bg-gray-100 text-gray-800" };
  }
};

// Helper to check if evaluation is urgent (due within 3 days)
const isUrgent = (dueDate: string) => {
  const due = new Date(dueDate);
  const now = new Date();
  const diff = (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diff <= 3 && diff >= 0;
};

// Format date for display
const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

// Evaluation card component (Action Inbox — leads with Evaluatee name)
const EvaluationCard = ({
  evaluation,
  basePath,
}: {
  evaluation: EvaluationAssignment;
  basePath: string;
}) => {
  const isClosed = Boolean(
    evaluation.is_closed ??
      (evaluation.form_status !== undefined ? evaluation.form_status !== "Active" : false)
  );
  const statusInfo = getStatusInfo(evaluation.status, isClosed);
  const urgent = evaluation.due_date ? isUrgent(evaluation.due_date) : false;
  const isSelfEvaluation = evaluation.evaluatee_id === evaluation.evaluator_id;
  const evaluateeDisplay = isSelfEvaluation
    ? "Self-Evaluation"
    : evaluation.evaluatee_name || evaluation.evaluatee_email || `Officer #${evaluation.evaluatee_id}`;

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h3 className="font-semibold text-base text-foreground leading-snug break-words">
                {evaluateeDisplay}
              </h3>
              <Badge className={statusInfo.className}>{statusInfo.label}</Badge>
              {isSelfEvaluation && <Badge variant="secondary">Self</Badge>}
              {urgent && !isClosed && (
                <AlertCircle
                  aria-label="Due soon"
                  className="w-4 h-4 text-destructive shrink-0"
                />
              )}
            </div>

            <p className="text-sm text-foreground/90 font-medium leading-snug mb-2 break-words">
              {evaluation.form_title || `Evaluation Form #${evaluation.form_id}`}
            </p>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-muted-foreground">
              {evaluation.due_date ? (
                <span
                  className={`inline-flex items-center gap-1 ${
                    urgent && !isClosed ? "text-destructive font-medium" : ""
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  Due {formatDate(evaluation.due_date)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  No deadline
                </span>
              )}
              {!isSelfEvaluation && evaluation.evaluatee_email && evaluation.evaluatee_name && (
                <span className="truncate max-w-full">{evaluation.evaluatee_email}</span>
              )}
            </div>
          </div>

          <div className="w-full sm:w-auto shrink-0">
            {evaluation.status === "Completed" ? (
              <Button
                variant="outline"
                size="sm"
                disabled
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                Submitted
              </Button>
            ) : evaluation.status === "Cancelled" ? (
              <Button
                variant="outline"
                size="sm"
                disabled
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
              >
                Cancelled
              </Button>
            ) : isClosed ? (
              <Button
                variant="outline"
                size="sm"
                disabled
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
              >
                Closed
              </Button>
            ) : (
              <Link to={`${basePath}evaluations/${evaluation.id}`} className="block w-full sm:w-auto">
                <Button size="sm" className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-5">
                  {evaluation.status === "In Progress" ? "Continue" : "Start"}
                </Button>
              </Link>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// Loading skeleton for evaluation card
const EvaluationCardSkeleton = () => (
  <Card>
    <CardContent className="p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="h-4 w-56 mb-2" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        <Skeleton className="h-11 sm:h-10 w-full sm:w-24" />
      </div>
    </CardContent>
  </Card>
);

const OfficerEvaluations = () => {
  const location = useLocation();
  const basePath = location.pathname.startsWith("/admin") ? "/admin/my-" : "/member/";
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("due-soon");

  // Fetch data from API
  const { data: currentUser } = useCurrentUser();
  const { data: pendingAssignments, isLoading: pendingLoading } = useMyPendingEvaluations();
  const { data: allAssignments, isLoading: allLoading } = useAssignments(
    { evaluator_id: currentUser?.id },
    { enabled: Boolean(currentUser?.id) }
  );

  // Combine, filter, and sort assignments
  const getFilteredEvaluations = (status: string) => {
    let evaluations: EvaluationAssignment[] = [];

    if (status === "pending") {
      evaluations = pendingAssignments?.filter((a) => a.status === "Pending") || [];
    } else if (status === "inprogress") {
      evaluations = pendingAssignments?.filter((a) => a.status === "In Progress") || [];
    } else if (status === "completed") {
      evaluations = allAssignments?.filter((a) => a.status === "Completed") || [];
    } else {
      evaluations = allAssignments ? [...allAssignments] : [];
    }

    // Apply search filter
    const trimmed = searchQuery.trim().toLowerCase();
    if (trimmed) {
      evaluations = evaluations.filter(
        (e) =>
          (e.form_title?.toLowerCase().includes(trimmed) || false) ||
          (e.evaluatee_name?.toLowerCase().includes(trimmed) || false) ||
          (e.evaluatee_email?.toLowerCase().includes(trimmed) || false)
      );
    }

    // Apply sort
    return [...evaluations].sort((a, b) => {
      if (sortBy === "due-soon") {
        const aTime = a.due_date ? new Date(a.due_date).getTime() : Infinity;
        const bTime = b.due_date ? new Date(b.due_date).getTime() : Infinity;
        return aTime - bTime;
      }
      if (sortBy === "due-late") {
        const aTime = a.due_date ? new Date(a.due_date).getTime() : -Infinity;
        const bTime = b.due_date ? new Date(b.due_date).getTime() : -Infinity;
        return bTime - aTime;
      }
      if (sortBy === "name-asc") {
        const aName = (a.evaluatee_name || a.evaluatee_email || "").toLowerCase();
        const bName = (b.evaluatee_name || b.evaluatee_email || "").toLowerCase();
        return aName.localeCompare(bName);
      }
      const aForm = (a.form_title || "").toLowerCase();
      const bForm = (b.form_title || "").toLowerCase();
      return aForm.localeCompare(bForm);
    });
  };

  const pendingCount = pendingAssignments?.filter((a) => a.status === "Pending").length || 0;
  const inProgressCount = pendingAssignments?.filter((a) => a.status === "In Progress").length || 0;
  const completedCount = allAssignments?.filter((a) => a.status === "Completed").length || 0;
  const totalCount = allAssignments?.length || 0;

  const renderEvaluationsList = (evaluations: EvaluationAssignment[], isLoading: boolean) => (
    <div className="space-y-3">
      {isLoading ? (
        <>
          <EvaluationCardSkeleton />
          <EvaluationCardSkeleton />
          <EvaluationCardSkeleton />
        </>
      ) : evaluations.length === 0 ? (
        <div className="bg-card rounded-xl border border-border text-center py-10 px-4 text-muted-foreground">
          No evaluations found
        </div>
      ) : (
        evaluations.map((evaluation) => (
          <EvaluationCard key={evaluation.id} evaluation={evaluation} basePath={basePath} />
        ))
      )}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in">
      <div className="page-header mb-0">
        <h1 className="page-title">My Evaluations</h1>
        <p className="page-description">Complete your assigned evaluation forms</p>
      </div>

      {/* Single responsive row: Search + functional Sort control */}
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="relative flex-1 min-w-0 sm:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none z-10" />
          <Input
            placeholder="Search by person or form..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 min-h-[44px] text-base sm:text-sm"
            aria-label="Search evaluations"
          />
        </div>
        <div className="w-[144px] sm:w-[180px] shrink-0">
          <Select
            value={sortBy}
            onValueChange={(value) => setSortBy(value as SortOption)}
            leftSection={<ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />}
            classNames={{ input: "min-h-[44px] text-xs sm:text-sm" }}
          >
            <SelectTrigger aria-label="Sort evaluations">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="due-soon">Due soonest</SelectItem>
              <SelectItem value="due-late">Due latest</SelectItem>
              <SelectItem value="name-asc">Evaluatee A–Z</SelectItem>
              <SelectItem value="form-asc">Form A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Scrollable M3 tabs — never wraps awkwardly on narrow screens */}
      <Tabs defaultValue="pending" className="w-full">
        <TabsList className="flex-nowrap overflow-x-auto no-scrollbar w-full sm:w-fit max-w-full">
          <TabsTrigger value="pending" className="shrink-0 whitespace-nowrap min-h-[40px]">
            Pending ({pendingCount})
          </TabsTrigger>
          <TabsTrigger value="inprogress" className="shrink-0 whitespace-nowrap min-h-[40px]">
            In Progress ({inProgressCount})
          </TabsTrigger>
          <TabsTrigger value="completed" className="shrink-0 whitespace-nowrap min-h-[40px]">
            Completed ({completedCount})
          </TabsTrigger>
          <TabsTrigger value="all" className="shrink-0 whitespace-nowrap min-h-[40px]">
            All ({totalCount})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4">
          {renderEvaluationsList(getFilteredEvaluations("pending"), pendingLoading)}
        </TabsContent>

        <TabsContent value="inprogress" className="mt-4">
          {renderEvaluationsList(getFilteredEvaluations("inprogress"), pendingLoading)}
        </TabsContent>

        <TabsContent value="completed" className="mt-4">
          {renderEvaluationsList(getFilteredEvaluations("completed"), allLoading)}
        </TabsContent>

        <TabsContent value="all" className="mt-4">
          {renderEvaluationsList(getFilteredEvaluations("all"), allLoading)}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default OfficerEvaluations;
