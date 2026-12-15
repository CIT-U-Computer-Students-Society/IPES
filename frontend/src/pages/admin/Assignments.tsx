import { useState, useMemo } from "react";
import { useMediaQuery } from "@mantine/hooks";
import {
  ClipboardList,
  Search,
  Users,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Send,
  ArrowLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { PaginationControls } from "@/components/PaginationControls";
import { useForms, usePaginatedAssignments } from "@/hooks/useEvaluations";

const ASSIGNMENTS_PAGE_SIZE = 25;

const AdminAssignments = () => {
  const isPhoneViewport = useMediaQuery("(max-width: 767px)", false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFormId, setSelectedFormId] = useState<number | null>(null);
  const [assignmentPage, setAssignmentPage] = useState(1);
  const [isReminderOpen, setIsReminderOpen] = useState(false);


  // API Hooks
  // Forms include server-annotated assignment/completion counts so we only
  // fetch a single server-paginated page of detailed rows for the selected form.
  const { data: forms = [], isLoading: formsLoading } = useForms();
  const {
    data: selectedAssignmentsPage,
    isLoading: selectedAssignmentsLoading,
    isFetching: selectedAssignmentsFetching,
  } = usePaginatedAssignments(
    selectedFormId !== null
      ? { form_id: selectedFormId, page: assignmentPage, page_size: ASSIGNMENTS_PAGE_SIZE }
      : undefined,
    { enabled: selectedFormId !== null }
  );

  const selectedFormAssignments = selectedAssignmentsPage?.results ?? [];
  const selectedFormAssignmentsTotal = selectedAssignmentsPage?.count ?? selectedFormAssignments.length;



  const getStatusColor = (status: string) => {
    switch (status) {
      case "Results Released": return "bg-purple-100 text-purple-700";
      case "Active": return "bg-green-100 text-green-700";
      case "Completed": return "bg-blue-100 text-blue-700";
      case "Scheduled": return "bg-yellow-100 text-yellow-700";
      case "Draft": return "bg-gray-100 text-gray-700";
      default: return "bg-muted text-muted-foreground";
    }
  };

  const getEvaluatorStatusIcon = (status: string) => {
    switch (status) {
      case "Completed": return <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />;
      case "In Progress": return <Clock className="w-4 h-4 text-yellow-600 shrink-0" />;
      default: return <AlertCircle className="w-4 h-4 text-muted-foreground shrink-0" />;
    }
  };

  const getAssignmentStatusBadgeClass = (status: string) => {
    switch (status) {
      case "Completed": return "bg-green-100 text-green-700";
      case "In Progress": return "bg-yellow-100 text-yellow-800";
      default: return "bg-muted text-muted-foreground";
    }
  };

  // Compile forms using server-annotated assignment counts
  const enrichedForms = useMemo(() => {
    return forms.map(form => {
      const displayStatus =
        form.status === 'Released'
          ? 'Results Released'
          : form.status;

      return {
        ...form,
        displayStatus,
        evaluatorsCount: form.assignments_count ?? 0,
        completedCount: form.completed_assignments_count ?? 0,
        inProgressCount: form.in_progress_assignments_count ?? 0,
        pendingCount: form.pending_assignments_count ?? 0,
      };
    });
  }, [forms]);

  const filteredForms = enrichedForms.filter(f =>
    f.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const activeCount = enrichedForms.filter(f => f.status === 'Active').length;
  const totalEvaluatorsCount = useMemo(
    () => enrichedForms.reduce((sum, f) => sum + f.evaluatorsCount, 0),
    [enrichedForms]
  );

  const selectedForm = useMemo(
    () => (selectedFormId !== null ? enrichedForms.find(f => f.id === selectedFormId) ?? null : null),
    [enrichedForms, selectedFormId]
  );

  const handleSelectForm = (formId: number) => {
    setSelectedFormId(formId);
    setAssignmentPage(1);
  };

  if (formsLoading) {
    return <div className="p-12 text-center text-muted-foreground animate-pulse">Loading administrative dashboard...</div>;
  }

  // Phone Master-Detail Drill-Down: Detail Screen (< 768px when a cycle is selected)
  if (isPhoneViewport && selectedForm) {
    const completionPct = selectedForm.evaluatorsCount
      ? (selectedForm.completedCount / selectedForm.evaluatorsCount) * 100
      : 0;

    return (
      <div className="space-y-4 animate-fade-in">
        {/* Back Navigation */}
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px] px-3.5 text-sm font-medium"
            onClick={() => setSelectedFormId(null)}
          >
            <ArrowLeft className="w-4 h-4 mr-2 shrink-0" />
            Back to Cycles
          </Button>
          <Badge className={`${getStatusColor(selectedForm.displayStatus)} shrink-0`}>
            {selectedForm.displayStatus}
          </Badge>
        </div>

        {/* Cycle Detail Header + 3-Part Completion Strip */}
        <Card>
          <CardHeader className="p-4 space-y-3">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Assignment Matrix
              </p>
              <CardTitle className="text-lg leading-snug break-words line-clamp-3">
                {selectedForm.title}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  {selectedForm.evaluatorsCount} assignment pair{selectedForm.evaluatorsCount === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  Due {selectedForm.end_date ? new Date(selectedForm.end_date).toLocaleDateString() : "N/A"}
                </span>
              </div>
            </div>

            <Progress
              value={completionPct}
              className="h-2"
              indicatorClassName={
                completionPct < 50 ? "bg-warning" : completionPct >= 80 ? "bg-success" : "bg-primary"
              }
            />

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-lg bg-green-50/70 border border-green-100 px-2.5 py-2 text-center">
                <div className="flex items-center justify-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0" />
                  <span className="text-base font-bold text-foreground tabular-nums">
                    {selectedForm.completedCount}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">Completed</p>
              </div>
              <div className="rounded-lg bg-yellow-50/70 border border-yellow-100 px-2.5 py-2 text-center">
                <div className="flex items-center justify-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-yellow-600 shrink-0" />
                  <span className="text-base font-bold text-foreground tabular-nums">
                    {selectedForm.inProgressCount}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">In Progress</p>
              </div>
              <div className="rounded-lg bg-muted/60 border border-border px-2.5 py-2 text-center">
                <div className="flex items-center justify-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="text-base font-bold text-foreground tabular-nums">
                    {selectedForm.pendingCount}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">Pending</p>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Stacked Evaluator -> Evaluatee Cards */}
        <div className="space-y-2.5">
          {selectedAssignmentsLoading ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground animate-pulse">
                Loading assignment matrix...
              </CardContent>
            </Card>
          ) : selectedFormAssignments.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No matrix generated for this form.
              </CardContent>
            </Card>
          ) : (
            selectedFormAssignments.map((assignment) => (
              <Card key={assignment.id} className="overflow-hidden">
                <CardContent className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                          Evaluator
                        </span>
                        <p className="text-sm font-medium text-foreground break-all [overflow-wrap:anywhere] leading-snug">
                          {assignment.evaluator_email}
                        </p>
                      </div>
                      <div className="pt-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                          Evaluatee
                        </span>
                        <p className="text-xs text-muted-foreground break-all [overflow-wrap:anywhere] leading-snug">
                          → {assignment.evaluatee_email}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${getAssignmentStatusBadgeClass(assignment.status)}`}
                    >
                      {getEvaluatorStatusIcon(assignment.status)}
                      <span>{assignment.status}</span>
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Pagination */}
        {(selectedFormAssignmentsTotal > ASSIGNMENTS_PAGE_SIZE || assignmentPage > 1) && (
          <Card className="overflow-hidden">
            <PaginationControls
              compact
              page={assignmentPage}
              pageSize={ASSIGNMENTS_PAGE_SIZE}
              totalCount={selectedFormAssignmentsTotal}
              onPageChange={setAssignmentPage}
              isLoading={selectedAssignmentsFetching}
            />
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="page-title">Evaluation Assignments</h1>
          <p className="page-description">Manage who evaluates whom</p>
        </div>
      </div>

      {/* KPI Summary Strip: Compact 3-Metric Strip on Phone (<768px), 4-Col Strip on Tablet/Desktop (>=768px) */}
      {isPhoneViewport ? (
        <div className="grid grid-cols-3 gap-2.5">
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-7 h-7 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                  <ClipboardList className="w-3.5 h-3.5 text-primary" />
                </div>
                <p className="text-lg font-bold text-foreground tabular-nums leading-none">{forms.length}</p>
              </div>
              <p className="text-[11px] text-muted-foreground leading-tight truncate">Cycles</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-7 h-7 rounded-md bg-green-100 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                </div>
                <p className="text-lg font-bold text-foreground tabular-nums leading-none">{activeCount}</p>
              </div>
              <p className="text-[11px] text-muted-foreground leading-tight truncate">Active</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-7 h-7 rounded-md bg-blue-100 flex items-center justify-center shrink-0">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                </div>
                <p className="text-lg font-bold text-foreground tabular-nums leading-none">{totalEvaluatorsCount}</p>
              </div>
              <p className="text-[11px] text-muted-foreground leading-tight truncate">Pairs</p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-3.5 sm:p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">{forms.length}</p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Total Form Cycles</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5 sm:p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-green-100 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-green-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">{activeCount}</p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Active Cycles</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5 sm:p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">{totalEvaluatorsCount}</p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Assignment Pairs</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5 sm:p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-yellow-100 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">0</p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Scheduled</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Master-Detail Grid: Single-column master list on phone; 5/7 split starting at md: (768px+) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Cycle Index */}
        <div className="md:col-span-5 space-y-3 sm:space-y-4 min-w-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search evaluation cycles..."
              className="pl-10 min-h-[44px] md:min-h-0"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="space-y-3">
            {filteredForms.map((form) => {
              const pct = form.evaluatorsCount
                ? (form.completedCount / form.evaluatorsCount) * 100
                : 0;
              const isSelected = selectedForm?.id === form.id;

              return (
                <Card
                  key={form.id}
                  role="button"
                  tabIndex={0}
                  className={`cursor-pointer transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    isSelected ? "ring-2 ring-primary bg-primary/[0.02]" : ""
                  }`}
                  onClick={() => handleSelectForm(form.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectForm(form.id);
                    }
                  }}
                >
                  <CardContent className="p-3.5 sm:p-4">
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-medium text-foreground leading-snug line-clamp-2 break-words">
                          {form.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge className={`${getStatusColor(form.displayStatus)} whitespace-nowrap`}>
                          {form.displayStatus}
                        </Badge>
                        {isPhoneViewport && (
                          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-muted-foreground mb-3">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        {form.evaluatorsCount} assignment pair{form.evaluatorsCount === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        Due {form.end_date ? new Date(form.end_date).toLocaleDateString() : "N/A"}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="text-muted-foreground">Completion</span>
                        <span className="font-medium tabular-nums">
                          {form.completedCount}/{form.evaluatorsCount || 0}
                        </span>
                      </div>
                      <Progress
                        value={pct}
                        className="h-2"
                        indicatorClassName={
                          pct < 50 ? "bg-warning" : pct >= 80 ? "bg-success" : "bg-primary"
                        }
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            {filteredForms.length === 0 && (
              <div className="text-center py-12 text-muted-foreground border rounded-lg border-dashed">
                No evaluation cycles found.
              </div>
            )}
          </div>
        </div>

        {/* Assignment Matrix Panel (Tablet md: & Desktop lg:) */}
        {!isPhoneViewport && (
          <div className="md:col-span-7 min-w-0">
            {selectedForm ? (
              <Card className="md:sticky md:top-20 lg:top-6 md:max-h-[calc(100dvh-140px)] flex flex-col overflow-hidden">
                <CardHeader className="flex-shrink-0 border-b p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-lg">Evaluator Matrix</CardTitle>
                      <p className="text-sm text-muted-foreground break-words line-clamp-2 mt-1">
                        Viewing pairings for <strong>{selectedForm.title}</strong>
                      </p>
                    </div>
                    <Badge className={`${getStatusColor(selectedForm.displayStatus)} shrink-0`}>
                      {selectedForm.displayStatus}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t text-xs sm:text-sm">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                      <span className="font-semibold tabular-nums">{selectedForm.completedCount}</span>
                      <span className="text-muted-foreground truncate">Completed</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Clock className="w-4 h-4 text-yellow-600 shrink-0" />
                      <span className="font-semibold tabular-nums">{selectedForm.inProgressCount}</span>
                      <span className="text-muted-foreground truncate">In Progress</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertCircle className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="font-semibold tabular-nums">{selectedForm.pendingCount}</span>
                      <span className="text-muted-foreground truncate">Pending</span>
                    </div>
                  </div>
                </CardHeader>

                <div className="flex-1 overflow-auto min-h-0">
                  <Table>
                    <TableHeader className="sticky top-0 bg-card z-10 shadow-sm">
                      <TableRow>
                        <TableHead>Evaluator / Evaluatee</TableHead>
                        <TableHead className="w-[124px]">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedAssignmentsLoading ? (
                        <TableRow>
                          <TableCell colSpan={2} className="text-center py-8 text-muted-foreground animate-pulse">
                            Loading assignment matrix...
                          </TableCell>
                        </TableRow>
                      ) : selectedFormAssignments.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                            No matrix generated for this form.
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedFormAssignments.map((assignment) => (
                          <TableRow key={assignment.id}>
                            <TableCell className="min-w-0">
                              <div className="min-w-0">
                                <p className="font-medium text-foreground text-sm break-all [overflow-wrap:anywhere]">
                                  {assignment.evaluator_email}
                                </p>
                                <p className="text-xs text-muted-foreground mt-0.5 break-all [overflow-wrap:anywhere]">
                                  → {assignment.evaluatee_email}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell className="align-top">
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                {getEvaluatorStatusIcon(assignment.status)}
                                <span className="text-xs font-medium">{assignment.status}</span>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                <PaginationControls
                  compact
                  page={assignmentPage}
                  pageSize={ASSIGNMENTS_PAGE_SIZE}
                  totalCount={selectedFormAssignmentsTotal}
                  onPageChange={setAssignmentPage}
                  isLoading={selectedAssignmentsFetching}
                />

                {selectedFormAssignmentsTotal > 0 && (
                  <div className="hidden lg:block px-4 py-3 border-t bg-muted/20 flex-shrink-0">
                    <Dialog open={isReminderOpen} onOpenChange={setIsReminderOpen}>
                      <DialogTrigger asChild>
                        <Button variant="ghost" size="sm" className="w-full text-muted-foreground hover:text-foreground">
                          <Send className="w-4 h-4 mr-2" />
                          Send Reminder to Pending
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-sm text-center p-6">
                        <DialogHeader>
                          <DialogTitle className="text-center">Coming Soon</DialogTitle>
                        </DialogHeader>
                        <div className="py-4 space-y-3">
                          <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto text-primary">
                            <Send className="w-6 h-6" />
                          </div>
                          <p className="text-sm text-muted-foreground">
                            The ability to send automated email reminders to evaluators with pending tasks will be available in a future update.
                          </p>
                        </div>
                        <Button onClick={() => setIsReminderOpen(false)} className="w-full mt-2">
                          Got it
                        </Button>
                      </DialogContent>
                    </Dialog>
                  </div>
                )}
              </Card>
            ) : (
              <Card className="md:sticky md:top-20 lg:top-6">
                <CardContent className="p-8 text-center">
                  <ClipboardList className="w-12 h-12 mx-auto text-muted-foreground mb-3 opacity-20" />
                  <p className="text-muted-foreground">Select a form cycle to view its detailed assignment matrix</p>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminAssignments;
