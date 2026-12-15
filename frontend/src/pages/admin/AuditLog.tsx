import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { useSuccessReveal } from "@/hooks/useSpinner";
import { useMemo, useState } from "react";
import { useDebouncedValue, useMediaQuery } from "@mantine/hooks";
import {
  History,
  Search,
  Filter,
  LogIn,
  FileEdit,
  Eye,
  UserPlus,
  Trash2,
  Shield,
  Download,
  AlertCircle,
  Clock,
  Globe,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Badge } from "@/components/ui/badge";
import { PaginationControls } from "@/components/PaginationControls";
import {
  usePaginatedAuditLogs,
  useAuditStats,
  formatAuditAction,
  type AuditLog as AuditLogItem,
} from "@/hooks/useAudit";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import { toast } from "@/lib/notifications";
import api from "@/lib/api";

const actionIcons: Record<string, typeof LogIn> = {
  login: LogIn,
  logout: LogIn,
  edit: FileEdit,
  update: FileEdit,
  updated: FileEdit,
  view: Eye,
  create: UserPlus,
  created: UserPlus,
  registered: UserPlus,
  delete: Trash2,
  deleted: Trash2,
  deactivated: Trash2,
  removed: Trash2,
  rejected: Trash2,
  permission: Shield,
  role_updated: Shield,
  published: Shield,
  activated: Shield,
  results_released: Eye,
  verified: Shield,
  approved: Shield,
  submitted: FileEdit,
  started: FileEdit,
};

const actionColors: Record<string, string> = {
  login: "bg-primary/10 text-primary",
  logout: "bg-muted text-muted-foreground",
  edit: "bg-warning/10 text-warning",
  update: "bg-warning/10 text-warning",
  updated: "bg-warning/10 text-warning",
  view: "bg-muted text-muted-foreground",
  create: "bg-success/10 text-success",
  created: "bg-success/10 text-success",
  registered: "bg-success/10 text-success",
  delete: "bg-destructive/10 text-destructive",
  deleted: "bg-destructive/10 text-destructive",
  deactivated: "bg-destructive/10 text-destructive",
  removed: "bg-destructive/10 text-destructive",
  rejected: "bg-destructive/10 text-destructive",
  permission: "bg-accent/10 text-accent",
  role_updated: "bg-accent/10 text-accent",
  published: "bg-success/10 text-success",
  activated: "bg-success/10 text-success",
  results_released: "bg-primary/10 text-primary",
  verified: "bg-success/10 text-success",
  approved: "bg-success/10 text-success",
  submitted: "bg-primary/10 text-primary",
  started: "bg-warning/10 text-warning",
};

const AUDIT_PAGE_SIZE = 25;

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTimelineDateHeading(isoDatetime: string): string {
  const date = new Date(isoDatetime);
  if (Number.isNaN(date.getTime())) return "Unknown Date";
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);
  const targetKey = getLocalDateKey(date);

  if (targetKey === todayKey) return "Today";
  if (targetKey === yesterdayKey) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const AuditLog = () => {
  const isCompactViewport = useMediaQuery("(max-width: 1023px)", false);
  const { activeOrganizationId } = useOrganizationState();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch] = useDebouncedValue(searchQuery, 250);
  const [actionFilter, setActionFilter] = useState("all");
  const [page, setPage] = useState(1);
  const exportFeedback = useSuccessReveal();
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    exportFeedback.reset();
    setIsExporting(true);
    try {
      const params = new URLSearchParams();
      if (activeOrganizationId) params.append("organization_id", String(activeOrganizationId));
      if (searchQuery) params.append("q", searchQuery);
      if (actionFilter !== "all") params.append("action", actionFilter);

      const response = await api.get(`/audit/export_csv/?${params.toString()}`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit_log_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      exportFeedback.trigger();
      toast.success("Export Successful", {
        description: "Your audit log CSV has been downloaded.",
      });
    } catch (error) {
      console.error("Export failed:", error);
      toast.error("Export Failed", {
        description: "There was an error generating your CSV export.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const {
    data: pageData,
    isLoading,
    isFetching,
    isError,
    error,
    refetch
  } = usePaginatedAuditLogs({
    organization_id: activeOrganizationId ?? undefined,
    page,
    page_size: AUDIT_PAGE_SIZE,
    q: debouncedSearch || undefined,
    action: actionFilter !== "all" ? actionFilter : undefined,
  });

  const { data: auditStats } = useAuditStats(activeOrganizationId ?? undefined);

  const logs = useMemo(() => pageData?.results ?? [], [pageData?.results]);
  const totalCount = pageData?.count ?? logs.length;

  const loginCount = auditStats?.logins ?? logs.filter((l) => l.action.includes('login')).length;
  const updateCount = auditStats?.updates ?? logs.filter((l) => l.action.includes('update')).length;
  const creationCount = auditStats?.creations ?? logs.filter((l) => l.action.includes('create')).length;
  const activeUsersCount = auditStats?.active_users ?? new Set(logs.map((l) => l.user_id)).size;

  const groupedTimeline = useMemo(() => {
    const groups: { key: string; heading: string; items: AuditLogItem[] }[] = [];
    const byKey = new Map<string, { key: string; heading: string; items: AuditLogItem[] }>();
    for (const log of logs) {
      const date = new Date(log.datetime);
      const key = Number.isNaN(date.getTime()) ? "unknown" : getLocalDateKey(date);
      let group = byKey.get(key);
      if (!group) {
        group = { key, heading: formatTimelineDateHeading(log.datetime), items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(log);
    }
    return groups;
  }, [logs]);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <IpesSpinner className="h-8 w-8" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6 animate-fade-in min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground">Audit Log</h1>
            <p className="text-sm sm:text-base text-muted-foreground">
              Immutable record of system events and member actions
            </p>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-destructive/50 p-6 sm:p-8 text-center flex flex-col items-center justify-center space-y-4">
          <AlertCircle className="w-12 h-12 text-destructive" />
          <div className="space-y-1 max-w-md">
            <p className="text-lg font-semibold text-foreground">Failed to load audit history</p>
            <p className="text-sm text-muted-foreground break-words">
              {error instanceof Error ? error.message : "An unexpected error occurred while fetching audit logs."}
            </p>
          </div>
          <Button variant="outline" className="min-h-[44px]" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground">Audit Log</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-0.5">
            Track all system activities and changes
          </p>
        </div>
        <Button
          variant="outline"
          className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] shrink-0"
          onClick={handleExport}
          disabled={isExporting}
        >
          {isExporting || exportFeedback.success ? (
            <IpesSpinner inline success={exportFeedback.success} className="w-4 h-4" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          {exportFeedback.success ? "Exported" : isExporting ? "Exporting..." : "Export Log"}
        </Button>
      </div>

      {/* Compact Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-card rounded-xl border border-border p-3.5 sm:p-4 text-center min-w-0">
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground">{loginCount}</p>
          <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">Logins</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-3.5 sm:p-4 text-center min-w-0">
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground">{updateCount}</p>
          <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">Edits Made</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-3.5 sm:p-4 text-center min-w-0">
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground">{creationCount}</p>
          <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">Creations</p>
        </div>
        <div className="bg-card rounded-xl border border-border p-3.5 sm:p-4 text-center min-w-0">
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground">{activeUsersCount}</p>
          <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">Active Users</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl border border-border p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search by user, action, or IP address..."
              className="pl-9 w-full min-h-[44px] sm:min-h-[40px]"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={actionFilter}
            onValueChange={(value) => {
              setActionFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-52 min-h-[44px] sm:min-h-[40px] shrink-0">
              <Filter className="w-4 h-4 mr-2 shrink-0" />
              <SelectValue placeholder="Filter by action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              <SelectItem value="login">Login</SelectItem>
              <SelectItem value="create">Created</SelectItem>
              <SelectItem value="update">Updated</SelectItem>
              <SelectItem value="delete">Deleted</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Audit Log Feed: Option A Chronological Event Timeline (< 1024px) OR Desktop Table (>= 1024px) */}
      <div className="bg-card rounded-xl border border-border overflow-hidden min-w-0">
        {isCompactViewport ? (
          <div className="p-4 sm:p-5">
            {logs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <History className="w-12 h-12 text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground font-medium">No audit logs found</p>
                <p className="text-sm text-muted-foreground mt-1">Try adjusting your search or filters</p>
              </div>
            ) : (
              <div className="space-y-6">
                {groupedTimeline.map((group) => (
                  <section key={group.key} className="space-y-3 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {group.heading}
                      </h2>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {group.items.length} {group.items.length === 1 ? "event" : "events"}
                      </span>
                    </div>

                    <ol className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                      {group.items.map((log) => {
                        const baseAction = log.action.split('(')[0].trim();
                        const actionCategory = baseAction.split('.')[1] || baseAction;
                        const IconComponent = actionIcons[actionCategory] || History;
                        const colorClass = actionColors[actionCategory] || "bg-muted text-muted-foreground";
                        const actorDisplay = log.user_name || log.user_email || `User #${log.user_id}`;
                        const showSecondaryEmail = Boolean(log.user_name && log.user_email && log.user_email !== log.user_name);

                        return (
                          <li key={log.id} className="relative min-w-0">
                            <span
                              className={cn(
                                "absolute -left-6 top-3.5 w-5 h-5 rounded-full flex items-center justify-center ring-4 ring-card",
                                colorClass
                              )}
                              aria-hidden="true"
                            >
                              <IconComponent className="w-3 h-3" />
                            </span>

                            <div className="rounded-lg border border-border bg-background/60 p-3.5 space-y-2 min-w-0">
                              <div className="min-w-0">
                                <span
                                  className={cn(
                                    "inline-flex items-start gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium leading-snug max-w-full",
                                    colorClass
                                  )}
                                >
                                  <IconComponent className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                  <span className="break-words min-w-0">
                                    {formatAuditAction(log.action)}
                                  </span>
                                </span>
                              </div>

                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground break-words">
                                  {actorDisplay}
                                </p>
                                {showSecondaryEmail && (
                                  <p className="text-xs text-muted-foreground break-all">
                                    {log.user_email}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2 border-t border-border/60 text-xs text-muted-foreground font-mono">
                                <span className="inline-flex items-center gap-1.5 shrink-0">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  {new Date(log.datetime).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    second: "2-digit",
                                  })}
                                </span>
                                <span className="inline-flex items-center gap-1.5 break-all min-w-0">
                                  <Globe className="w-3 h-3 shrink-0" />
                                  {log.ip_address || "N/A"}
                                </span>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="font-semibold">Timestamp</TableHead>
                  <TableHead className="font-semibold">User</TableHead>
                  <TableHead className="font-semibold">Action</TableHead>
                  <TableHead className="font-semibold">IP Address</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => {
                  const baseAction = log.action.split('(')[0].trim();
                  const actionCategory = baseAction.split('.')[1] || baseAction;
                  const IconComponent = actionIcons[actionCategory] || History;
                  const colorClass = actionColors[actionCategory] || "bg-muted text-muted-foreground";

                  return (
                    <TableRow key={log.id} className="hover:bg-muted/30">
                      <TableCell className="font-mono text-sm text-muted-foreground whitespace-nowrap">
                        {new Date(log.datetime).toLocaleString()}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {log.user_name || log.user_email || `User #${log.user_id}`}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={colorClass} leftSection={<IconComponent className="w-3 h-3" />}>
                          {formatAuditAction(log.action)}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm text-muted-foreground">
                        {log.ip_address || "N/A"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {logs.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <History className="w-12 h-12 text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground">No audit logs found</p>
                <p className="text-sm text-muted-foreground mt-1">Try adjusting your search or filters</p>
              </div>
            )}
          </>
        )}

        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          <PaginationControls
            page={page}
            pageSize={AUDIT_PAGE_SIZE}
            totalCount={totalCount}
            onPageChange={setPage}
            isLoading={isFetching}
          />
        </div>
      </div>
    </div>
  );
};

export default AuditLog;
