import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { useState } from "react";
import { useMediaQuery } from "@mantine/hooks";
import { Modal } from "@mantine/core";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Users,
  Award,
  Download,
  AlertCircle,
  Maximize2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { useForms, useFormAnalytics, useExportFormAnalytics } from "@/hooks/useEvaluations";
import { toast } from "@/lib/notifications";

const AdminAnalytics = () => {
  const isMobileViewport = useMediaQuery("(max-width: 767px)", false);
  const [isChartExpanded, setIsChartExpanded] = useState(false);

  const {
    data: forms,
    isLoading: isLoadingForms,
    isError: isFormsError,
    error: formsError,
    refetch: refetchForms,
  } = useForms(); // Fetch all forms for the org
  const [chosenFormId, setSelectedFormId] = useState<string>("all");

  const availableForms = (forms || []).filter(form => {
    // Hide soft-deleted forms
    if (form.is_deleted) return false;
    // Hide draft forms
    return form.status !== 'Draft';
  });

  const defaultForm = availableForms.find(f => f.status === 'Active') || availableForms[0];
  const selectedFormId = chosenFormId === "all" && defaultForm ? String(defaultForm.id) : chosenFormId;

  const formIdToFetch = selectedFormId !== "all" ? parseInt(selectedFormId, 10) : undefined;

  const {
    data: analyticsData,
    isLoading: isLoadingAnalytics,
    isError: isAnalyticsError,
    error: analyticsError,
    refetch: refetchAnalytics,
  } = useFormAnalytics(formIdToFetch);

  const exportMutation = useExportFormAnalytics();

  const getExportData = async () => {
    if (!formIdToFetch) return null;
    let exportedData;
    try {
      exportedData = await exportMutation.mutateAsync(formIdToFetch);
    } catch {
      toast.error("Export failed", { description: "Unable to load analytics. Please try again." });
      return null;
    }

    // Aggregate the data well into a flat structure suitable for CSV or direct JSON
    return {
      form_details: exportedData.form_details,
      overview: {
        form_id: selectedFormId,
        overall_score: exportedData.overall_score,
        total_evaluations: exportedData.total_evaluations,
        participation_rate: exportedData.participation_rate,
      },
      top_questions: exportedData.category_data,
      top_performers: exportedData.top_performers,
      unit_performance: exportedData.unit_breakdown,
      raw_responses: exportedData.raw_data
    };
  };

  const handleExportJSON = async () => {
    const data = await getExportData();
    if (!data) return;

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `analytics_form_${selectedFormId}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();

    toast.success("Success", {
      description: "Analytics data exported as JSON",
    });
  };

  const handleExportCSV = async () => {
    const data = await getExportData();
    if (!data) return;

    let csvContent = "";

    // 0. Form Details Section
    csvContent += "FORM DETAILS\n";
    csvContent += "title,description,created_at,end_date,status\n";
    if (data.form_details) {
      const title = `"${(data.form_details.title || "").replace(/"/g, '""')}"`;
      const desc = `"${(data.form_details.description || "").replace(/"/g, '""')}"`;
      csvContent += `${title},${desc},${data.form_details.created_at || ""},${data.form_details.end_date || ""},${data.form_details.status || ""}\n\n`;
    }

    // 1. Overview Section
    csvContent += "OVERVIEW\n";
    csvContent += "overall_score,total_evaluations,participation_rate\n";
    csvContent += `${data.overview.overall_score},${data.overview.total_evaluations},${data.overview.participation_rate}%\n\n`;

    // 2. Top Questions
    csvContent += "TOP QUESTIONS\n";
    csvContent += "question,average_score\n";
    data.top_questions.forEach(q => {
      // Escape quotes for CSV
      const escapedName = `"${q.name.replace(/"/g, '""')}"`;
      csvContent += `${escapedName},${q.score}\n`;
    });
    csvContent += "\n";

    // 3. Top Performers
    csvContent += "TOP PERFORMERS\n";
    csvContent += "rank,name,unit,score\n";
    data.top_performers.forEach(p => {
      csvContent += `${p.rank},"${p.name}","${p.unit}",${p.score}\n`;
    });
    csvContent += "\n";

    // 4. Unit Performance
    csvContent += "UNIT PERFORMANCE\n";
    csvContent += "unit,members_evaluated,average_score,completion_rate\n";
    data.unit_performance.forEach(u => {
      csvContent += `"${u.unit}",${u.members},${u.avgScore},${u.completion}%\n`;
    });
    csvContent += "\n";

    // 5. Raw Data
    csvContent += "RAW DATA\n";
    csvContent += "evaluator,evaluatee,question,score,response,submitted_at\n";
    if (data.raw_responses && data.raw_responses.length > 0) {
      data.raw_responses.forEach(r => {
        const escapedQuestion = `"${r.question_text.replace(/"/g, '""')}"`;
        const escapedResponse = r.text_response ? `"${r.text_response.replace(/"/g, '""')}"` : "";
        csvContent += `"${r.evaluator_name}","${r.evaluatee_name}",${escapedQuestion},${r.score ?? ""},${escapedResponse},${r.submitted_at || ""}\n`;
      });
    } else {
      csvContent += "No raw responses available.\n";
    }

    const dataStr = "data:text/csv;charset=utf-8," + encodeURIComponent(csvContent);
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `analytics_form_${selectedFormId}.csv`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();

    toast.success("Success", {
      description: "Analytics data exported as CSV",
    });
  };

  const isLoading = isLoadingForms || isLoadingAnalytics;

  const categoryData = analyticsData?.category_data ?? [];
  const maxQuestionScore = Math.max(
    5,
    ...categoryData.map((item) => (typeof item.score === "number" ? item.score : 0))
  );
  const questionChartHeight = Math.max(260, categoryData.length * 46 + 44);
  const unitData = analyticsData?.unit_data ?? [];
  const totalUnitDistribution = unitData.reduce((sum, item) => sum + (item.value || 0), 0);

  return (
    <div className="space-y-5 sm:space-y-6 min-w-0">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Analytics & Reports</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Comprehensive evaluation insights and performance metrics
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          <Select
            value={selectedFormId}
            onValueChange={setSelectedFormId}
            disabled={isLoadingForms || availableForms.length === 0}
          >
            <SelectTrigger className="w-full sm:w-64 min-h-[44px] sm:min-h-[40px]">
              <SelectValue placeholder="Select Evaluation Form" />
            </SelectTrigger>
            <SelectContent>
              {availableForms.map((form) => (
                <SelectItem key={form.id} value={form.id.toString()}>
                  {form.title} {form.status === 'Active' ? '(Active)' : '(Archived/Released)'}
                </SelectItem>
              ))}
              {availableForms.length === 0 && (
                <SelectItem value="all" disabled>No forms available</SelectItem>
              )}
            </SelectContent>
          </Select>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] shrink-0"
                disabled={!formIdToFetch || isLoading || exportMutation.isPending}
              >
                <Download className="w-4 h-4" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleExportCSV}>
                Export as CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportJSON}>
                Export as JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-10 sm:p-12 h-64 border rounded-xl bg-card text-card-foreground shadow-sm">
          <IpesSpinner className="w-8 h-8 mb-4" />
          <p className="text-sm sm:text-base text-muted-foreground">Loading analytics data...</p>
        </div>
      ) : isFormsError || isAnalyticsError ? (
        <div className="flex flex-col items-center justify-center p-8 sm:p-12 min-h-[16rem] border border-destructive/50 rounded-xl bg-card text-center space-y-4 shadow-sm">
          <AlertCircle className="w-10 h-10 text-destructive" />
          <div className="space-y-1 max-w-md">
            <p className="font-semibold text-foreground">Failed to load analytics</p>
            <p className="text-sm text-muted-foreground break-words">
              {(isFormsError ? formsError : analyticsError) instanceof Error
                ? (isFormsError ? formsError : analyticsError)?.message
                : "An unexpected error occurred while loading analytics."}
            </p>
          </div>
          <Button
            variant="outline"
            className="min-h-[44px]"
            onClick={() => {
              if (isFormsError) refetchForms();
              if (isAnalyticsError) refetchAnalytics();
            }}
          >
            Retry
          </Button>
        </div>
      ) : !analyticsData ? (
        <div className="flex flex-col items-center justify-center p-8 sm:p-12 h-64 border rounded-xl bg-card text-muted-foreground text-center shadow-sm">
          <BarChart3 className="w-12 h-12 mb-4 opacity-50" />
          <p className="text-sm sm:text-base">Please select an evaluation form to view its analytics.</p>
        </div>
      ) : (
        <>
          {/* Compact Executive Brief KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Card className="min-w-0">
              <CardContent className="p-3.5 sm:p-5">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm text-muted-foreground truncate">Overall Score</p>
                    <p className="text-2xl sm:text-3xl font-bold tabular-nums text-foreground mt-1">
                      {analyticsData.overall_score}
                    </p>
                  </div>
                  <span
                    className="inline-flex items-center justify-center rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground shrink-0"
                    aria-label="No trend baseline"
                  >
                    —
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardContent className="p-3.5 sm:p-5">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm text-muted-foreground truncate">Total Evaluations</p>
                    <p className="text-2xl sm:text-3xl font-bold tabular-nums text-foreground mt-1">
                      {analyticsData.total_evaluations}
                    </p>
                  </div>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardContent className="p-3.5 sm:p-5">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm text-muted-foreground truncate">Participation Rate</p>
                    <p className="text-2xl sm:text-3xl font-bold tabular-nums text-foreground mt-1">
                      {analyticsData.participation_rate}%
                    </p>
                  </div>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardContent className="p-3.5 sm:p-5">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm text-muted-foreground truncate">Top Performer</p>
                    <p
                      className="text-base sm:text-xl font-bold text-foreground mt-1.5 truncate"
                      title={analyticsData.top_performers.length > 0 ? analyticsData.top_performers[0].name : 'N/A'}
                    >
                      {analyticsData.top_performers.length > 0 ? analyticsData.top_performers[0].name : 'N/A'}
                    </p>
                  </div>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#FCBD78]/20 flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 dark:text-[#FCBD78]" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Question Average Scores */}
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-base sm:text-lg">Top Scoring Questions</CardTitle>
                {isMobileViewport && categoryData.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-[40px] shrink-0"
                    onClick={() => setIsChartExpanded(true)}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Expand chart
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              {categoryData.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No question score data available yet.
                </p>
              ) : isMobileViewport ? (
                /* Mobile label-above-bar cards for readable wrapped questions on 360-767px */
                <div className="space-y-3">
                  {categoryData.map((item, idx) => {
                    const pct = Math.max(0, Math.min(100, (item.score / maxQuestionScore) * 100));
                    return (
                      <div
                        key={`${item.name}-${idx}`}
                        className="rounded-lg border border-border bg-muted/20 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-medium text-foreground leading-snug break-words min-w-0">
                            {item.name}
                          </p>
                          <span className="text-sm font-bold tabular-nums text-[#293F55] dark:text-[#FCBD78] shrink-0">
                            {item.score}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#293F55] dark:bg-[#FCBD78] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={questionChartHeight}>
                  <BarChart
                    data={categoryData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, bottom: 4, left: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                    <XAxis type="number" domain={[0, 'dataMax + 1']} />
                    <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="score" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Portrait Tablet (md:grid-cols-2) & Desktop (lg:grid-cols-3) Leaderboard + Distribution */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {/* Top Performers */}
            <Card className="min-w-0 md:col-span-1 lg:col-span-1">
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Top Performers</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                <div className="space-y-3.5">
                  {analyticsData.top_performers.map((performer) => (
                    <div key={performer.rank} className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                          performer.rank === 1
                            ? 'bg-yellow-100 text-yellow-700'
                            : performer.rank === 2
                              ? 'bg-gray-100 text-gray-700'
                              : performer.rank === 3
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {performer.rank}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm sm:text-base text-foreground truncate">
                          {performer.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{performer.unit}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-semibold tabular-nums">{performer.score}</span>
                        {performer.trend === "up" && <TrendingUp className="w-4 h-4 text-green-600" />}
                        {performer.trend === "down" && <TrendingDown className="w-4 h-4 text-red-600" />}
                      </div>
                    </div>
                  ))}
                  {analyticsData.top_performers.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-6">
                      No performance data available yet.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Score Distribution by Unit (Clean Donut + Keyed Numerical Legend) */}
            <Card className="min-w-0 md:col-span-1 lg:col-span-2">
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Score Distribution by Unit</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                {unitData.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No unit score distribution data available yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-6 flex items-center justify-center min-w-0">
                      <ResponsiveContainer width="100%" height={240}>
                        <PieChart>
                          <Pie
                            data={unitData}
                            cx="50%"
                            cy="50%"
                            innerRadius={56}
                            outerRadius={92}
                            paddingAngle={4}
                            dataKey="value"
                          >
                            {unitData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="lg:col-span-6 space-y-2 min-w-0">
                      {unitData.map((unit) => {
                        const share = totalUnitDistribution > 0
                          ? Math.round((unit.value / totalUnitDistribution) * 100)
                          : 0;
                        return (
                          <div
                            key={unit.name}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 min-w-0"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: unit.color }}
                              />
                              <span className="text-sm font-medium text-foreground truncate">
                                {unit.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-sm font-bold text-foreground">{unit.value}</span>
                              {totalUnitDistribution > 0 && (
                                <span className="text-xs text-muted-foreground">({share}%)</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Performance by Unit — Cards on < md, Table on >= md */}
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="text-base sm:text-lg">Performance by Unit</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              {analyticsData.unit_breakdown.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  No unit performance data available yet.
                </p>
              ) : isMobileViewport ? (
                <div className="space-y-3">
                  {analyticsData.unit_breakdown.map((unit) => (
                    <div
                      key={unit.unit}
                      className="rounded-xl border border-border bg-card p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground break-words">
                            {unit.unit}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {unit.members} {unit.members === 1 ? "member" : "members"} evaluated
                          </p>
                        </div>
                        <Badge
                          variant={unit.avgScore >= 4.3 ? "default" : "secondary"}
                          className="shrink-0 tabular-nums"
                        >
                          Avg {unit.avgScore}
                        </Badge>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Evaluation completion</span>
                          <span className="font-medium tabular-nums text-foreground">
                            {unit.completion}%
                          </span>
                        </div>
                        <Progress value={unit.completion} className="h-2 w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-auto max-h-[340px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Unit</TableHead>
                        <TableHead className="text-center">Members evaluated</TableHead>
                        <TableHead className="text-center">Avg Score</TableHead>
                        <TableHead>Eval. Completion</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {analyticsData.unit_breakdown.map((unit) => (
                        <TableRow key={unit.unit}>
                          <TableCell className="font-medium">{unit.unit}</TableCell>
                          <TableCell className="text-center tabular-nums">{unit.members}</TableCell>
                          <TableCell className="text-center">
                            <Badge variant={unit.avgScore >= 4.3 ? "default" : "secondary"} className="tabular-nums">
                              {unit.avgScore}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Progress value={unit.completion} className="h-2 w-24" />
                              <span className="text-sm tabular-nums text-muted-foreground">
                                {unit.completion}%
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Full-screen Chart Inspection Modal for Mobile */}
          <Modal
            opened={isChartExpanded}
            onClose={() => setIsChartExpanded(false)}
            fullScreen
            title="Top Scoring Questions"
            classNames={{
              title: "font-semibold text-foreground",
              body: "p-4",
            }}
          >
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Scroll horizontally or tap bars to inspect exact question averages.
              </p>
              <div className="w-full overflow-x-auto pb-2">
                <div className="min-w-[540px]">
                  <ResponsiveContainer width="100%" height={Math.max(320, questionChartHeight)}>
                    <BarChart
                      data={categoryData}
                      layout="vertical"
                      margin={{ top: 8, right: 24, bottom: 8, left: 12 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                      <XAxis type="number" domain={[0, 'dataMax + 1']} />
                      <YAxis type="category" dataKey="name" width={180} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="score" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
};

export default AdminAnalytics;
