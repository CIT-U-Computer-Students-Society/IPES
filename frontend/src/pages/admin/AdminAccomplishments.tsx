import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { useSpinnerMutation } from "@/hooks/useSpinner";
import { ProofLink } from "@/components/ProofLink";
import { PaginationControls } from "@/components/PaginationControls";
import { useState } from "react";
import { useDebouncedValue, useMediaQuery } from "@mantine/hooks";
import {
  Trophy,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  Eye,
  AlertCircle,
  RotateCcw,
  Calendar,
  User,
  Paperclip,
} from "lucide-react";
import { formatApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  usePaginatedAccomplishments,
  useAccomplishmentSummary,
  useVerifyAccomplishment,
  Accomplishment,
} from "@/hooks/usePortfolio";
import { useCurrentUser } from "@/hooks/useUsers";
import { toast } from "@/lib/notifications";
import { useOrganizationState } from "@/contexts/OrganizationContext";

const ACCOMPLISHMENTS_PAGE_SIZE = 25;

const TAB_TO_STATUS: Record<string, string | undefined> = {
  pending: "Pending",
  verified: "Verified",
  rejected: "Rejected",
  all: undefined,
};

const AdminAccomplishments = () => {
  const isCompactViewport = useMediaQuery("(max-width: 1023px)", false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch] = useDebouncedValue(searchQuery, 250);
  const [activeTab, setActiveTab] = useState("pending");
  const [page, setPage] = useState(1);
  const [selectedAccomplishment, setSelectedAccomplishment] = useState<Accomplishment | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [pendingAction, setPendingAction] = useState<'Verified' | 'Rejected' | null>(null);

  const { activeOrganizationId } = useOrganizationState();
  const { data: currentUser } = useCurrentUser();
  const statusFilter = TAB_TO_STATUS[activeTab];
  const {
    data: pageData,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = usePaginatedAccomplishments({
    organization_id: activeOrganizationId ?? undefined,
    status: statusFilter,
    q: debouncedSearch || undefined,
    page,
    page_size: ACCOMPLISHMENTS_PAGE_SIZE,
  });

  const { data: summary } = useAccomplishmentSummary(activeOrganizationId ?? undefined);

  const accomplishments = pageData?.results ?? [];
  const totalFilteredCount = pageData?.count ?? accomplishments.length;

  const verifyAccomplishment = useSpinnerMutation(useVerifyAccomplishment());

  const getStatusColor = (status: string) => {
    const base = "cursor-default transition-colors";
    switch (status) {
      case "Verified": return `${base} bg-green-100 text-green-700 hover:bg-green-200`;
      case "Pending": return `${base} bg-yellow-100 text-yellow-700 hover:bg-yellow-200`;
      case "Rejected": return `${base} bg-red-100 text-red-700 hover:bg-red-200`;
      default: return `${base} bg-muted text-muted-foreground hover:bg-muted/80`;
    }
  };

  const getStatusAccentBorder = (status: string) => {
    switch (status) {
      case "Verified": return "border-l-green-500";
      case "Pending": return "border-l-[#FCBD78]";
      case "Rejected": return "border-l-red-500";
      default: return "border-l-border";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Verified": return <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />;
      case "Pending": return <Clock className="w-4 h-4 text-yellow-600 shrink-0" />;
      case "Rejected": return <XCircle className="w-4 h-4 text-red-600 shrink-0" />;
      default: return null;
    }
  };

  const filteredAccomplishments = accomplishments.filter(a => {
    const matchesSearch = !searchQuery ||
      a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (a.user_name || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTab = activeTab === "all" || a.status.toLowerCase() === activeTab;
    return matchesSearch && matchesTab;
  });

  const handleOpenReview = (acc: Accomplishment) => {
    setSelectedAccomplishment(acc);
    setReviewNotes("");
    setPendingAction(null);
  };

  const handleDialogChange = (open: boolean) => {
    if (!open && verifyAccomplishment.isPending) return;
    if (!open) {
      setReviewNotes("");
      setSelectedAccomplishment(null);
      setPendingAction(null);
    }
  };

  const handleVerify = async (status: 'Verified' | 'Rejected') => {
    if (!selectedAccomplishment) return;
    if (selectedAccomplishment.user_id === currentUser?.id) {
      toast.error("Action Blocked", {
        description: "You cannot verify or reject your own accomplishment.",
      });
      return;
    }
    if (status === 'Rejected' && !reviewNotes.trim()) {
      toast.error("Rejection Reason Required", {
        description: "Please provide a reason before rejecting this accomplishment.",
      });
      return;
    }
    setPendingAction(status);
    try {
      await verifyAccomplishment.mutateAsync({
        id: selectedAccomplishment.id,
        data: {
          status,
          comments: reviewNotes.trim(),
        },
      });
      toast.success("Success", {
        description: `Accomplishment ${status.toLowerCase()} successfully.`,
      });
      setReviewNotes("");
      setSelectedAccomplishment(null);
      setPendingAction(null);
    } catch (error) {
      toast.error("Error", {
        description: formatApiError(error),
      });
    } finally {
      setPendingAction(null);
    }
  };

  const stats = {
    pending: summary?.pending ?? accomplishments.filter(a => a.status === "Pending").length,
    verified: summary?.verified ?? accomplishments.filter(a => a.status === "Verified").length,
    rejected: summary?.rejected ?? accomplishments.filter(a => a.status === "Rejected").length,
    total: summary?.total ?? accomplishments.length,
  };

  return (
    <div className="space-y-5 sm:space-y-6 min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Accomplishment Review</h1>
          <p className="text-sm sm:text-base text-muted-foreground">Verify and manage officer accomplishments</p>
        </div>
      </div>

      {/* Compact Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <Card>
          <CardContent className="p-3.5 sm:p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-yellow-100 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-600" />
              </div>
              <div className="min-w-0">
                <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground leading-tight">
                  {isError && accomplishments.length === 0 ? '-' : stats.pending}
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Pending</p>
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
                <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground leading-tight">
                  {isError && accomplishments.length === 0 ? '-' : stats.verified}
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Verified</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                <XCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-600" />
              </div>
              <div className="min-w-0">
                <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground leading-tight">
                  {isError && accomplishments.length === 0 ? '-' : stats.rejected}
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Rejected</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-xl sm:text-2xl font-bold tabular-nums text-foreground leading-tight">
                  {isError && accomplishments.length === 0 ? '-' : stats.total}
                </p>
                <p className="text-xs sm:text-sm text-muted-foreground truncate">Total</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Status Inbox / Desktop Table */}
      <Card className="min-w-0 overflow-hidden">
        <CardHeader className="p-4 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <Tabs
              value={activeTab}
              onValueChange={(value) => {
                setActiveTab(value);
                setPage(1);
              }}
              className="w-full md:w-auto min-w-0"
            >
              <TabsList className="w-full md:w-auto !flex !flex-nowrap overflow-x-auto no-scrollbar gap-1">
                <TabsTrigger
                  value="pending"
                  className="flex-auto sm:flex-none shrink-0 whitespace-nowrap min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3.5 text-xs sm:text-sm"
                >
                  Pending ({stats.pending})
                </TabsTrigger>
                <TabsTrigger
                  value="verified"
                  className="flex-auto sm:flex-none shrink-0 whitespace-nowrap min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3.5 text-xs sm:text-sm"
                >
                  Verified
                </TabsTrigger>
                <TabsTrigger
                  value="rejected"
                  className="flex-auto sm:flex-none shrink-0 whitespace-nowrap min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3.5 text-xs sm:text-sm"
                >
                  Rejected
                </TabsTrigger>
                <TabsTrigger
                  value="all"
                  className="flex-auto sm:flex-none shrink-0 whitespace-nowrap min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3.5 text-xs sm:text-sm"
                >
                  All
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative w-full md:w-64 lg:w-72 shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search title or officer..."
                className="pl-10 w-full min-h-[44px] sm:min-h-[40px]"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </CardHeader>

        {isError && accomplishments.length > 0 && (
          <div className="mx-4 sm:mx-6 mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 sm:mt-0" />
              <span className="break-words">Failed to update accomplishments. Showing previously loaded records.</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="min-h-[40px] sm:min-h-0 sm:h-7 text-xs shrink-0 self-end sm:self-auto">
              <RotateCcw className="w-3 h-3" />
              Retry
            </Button>
          </div>
        )}

        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          {isCompactViewport ? (
            /* Option B: Status Inbox Cards (< 1024px) */
            <div>
              {isLoading ? (
                <div className="flex justify-center py-10 text-muted-foreground">
                  <IpesSpinner className="w-6 h-6" />
                </div>
              ) : isError && accomplishments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center space-y-3">
                  <AlertCircle className="w-8 h-8 text-destructive" />
                  <div className="space-y-1 max-w-md">
                    <p className="font-semibold text-foreground">Failed to load accomplishments</p>
                    <p className="text-sm text-muted-foreground break-words">
                      {formatApiError(error)}
                    </p>
                  </div>
                  <Button variant="outline" onClick={() => refetch()} className="min-h-[44px]">
                    <RotateCcw className="w-4 h-4" />
                    Retry
                  </Button>
                </div>
              ) : filteredAccomplishments.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground text-sm">
                  No accomplishments found.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredAccomplishments.map((acc) => (
                    <div
                      key={acc.id}
                      className={cn(
                        "rounded-xl border border-border border-l-4 bg-card p-4 flex flex-col justify-between gap-3 transition-colors hover:border-primary/30 min-w-0",
                        getStatusAccentBorder(acc.status)
                      )}
                    >
                      <div className="space-y-2.5 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <Badge variant="outline" className="capitalize shrink-0">
                            {acc.type}
                          </Badge>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {getStatusIcon(acc.status)}
                            <Badge className={getStatusColor(acc.status)}>{acc.status}</Badge>
                          </div>
                        </div>

                        <div className="space-y-1 min-w-0">
                          <h3 className="font-semibold text-foreground leading-snug break-words">
                            {acc.title}
                          </h3>
                          {acc.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2 break-words">
                              {acc.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground pt-1">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <User className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate font-medium text-foreground/90">
                              {acc.user_name || 'Unknown Officer'}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                            {new Date(acc.date_completed).toLocaleDateString()}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/60">
                        {acc.proof_link ? (
                          <ProofLink
                            url={acc.proof_link}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline min-h-[44px] px-2 -ml-2 rounded-md"
                          >
                            <Paperclip className="w-3.5 h-3.5 shrink-0" />
                            <span>Proof attached</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-label="View proof" />
                          </ProofLink>
                        ) : (
                          <span className="text-xs text-muted-foreground">No proof link</span>
                        )}

                        <Button
                          variant={acc.status === "Pending" ? "default" : "outline"}
                          size="sm"
                          onClick={() => handleOpenReview(acc)}
                          className="min-h-[44px] px-4 shrink-0"
                        >
                          <Eye className="w-4 h-4" />
                          <span>{acc.status === "Pending" ? "Review" : "View"}</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Desktop Table (>= 1024px) */
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Accomplishment</TableHead>
                  <TableHead>Officer</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      <IpesSpinner className="w-6 h-6 mx-auto" />
                    </TableCell>
                  </TableRow>
                ) : isError && accomplishments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <AlertCircle className="w-8 h-8 text-destructive" />
                        <div className="space-y-1">
                          <p className="font-semibold text-foreground">Failed to load accomplishments</p>
                          <p className="text-sm text-muted-foreground">
                            {formatApiError(error)}
                          </p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => refetch()}>
                          <RotateCcw className="w-4 h-4 mr-2" />
                          Retry
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredAccomplishments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No accomplishments found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAccomplishments.map((acc) => (
                    <TableRow key={acc.id}>
                      <TableCell>
                        <div className="max-w-xs">
                          <p className="font-medium text-foreground truncate">{acc.title}</p>
                          <p className="text-xs text-muted-foreground truncate">{acc.description}</p>
                        </div>
                      </TableCell>
                      <TableCell>{acc.user_name || 'Unknown Officer'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">{acc.type}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(acc.date_completed).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {getStatusIcon(acc.status)}
                          <Badge className={getStatusColor(acc.status)}>{acc.status}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {acc.proof_link && (
                            <ProofLink url={acc.proof_link} className="inline-flex rounded p-2 hover:bg-muted">
                              <ExternalLink className="w-4 h-4" aria-label="View proof" />
                            </ProofLink>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenReview(acc)}
                            aria-label={`Review ${acc.title}`}
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}

          <div className="mt-4">
            <PaginationControls
              page={page}
              pageSize={ACCOMPLISHMENTS_PAGE_SIZE}
              totalCount={totalFilteredCount}
              onPageChange={setPage}
              isLoading={isFetching}
            />
          </div>
        </CardContent>
      </Card>

      {/* Review Dialog — single clean scroll container, no nested scroll traps */}
      <Dialog open={selectedAccomplishment !== null} onOpenChange={handleDialogChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Review Accomplishment</DialogTitle>
          </DialogHeader>
          {selectedAccomplishment && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
                <div className="flex items-center gap-1.5">
                  {getStatusIcon(selectedAccomplishment.status)}
                  <Badge className={getStatusColor(selectedAccomplishment.status)}>
                    {selectedAccomplishment.status}
                  </Badge>
                </div>
                <span className="text-xs text-muted-foreground">
                  Completed {new Date(selectedAccomplishment.date_completed).toLocaleDateString()}
                </span>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Title</Label>
                <p className="font-semibold text-foreground break-words">{selectedAccomplishment.title}</p>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Description</Label>
                <p className="text-sm text-foreground/90 break-words whitespace-pre-wrap leading-relaxed">
                  {selectedAccomplishment.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-muted/40 border border-border/60">
                <div className="min-w-0">
                  <Label className="text-xs text-muted-foreground">Officer</Label>
                  <p className="font-medium text-sm text-foreground break-words">
                    {selectedAccomplishment.user_name || 'Unknown Officer'}
                  </p>
                </div>
                <div className="min-w-0">
                  <Label className="text-xs text-muted-foreground">Type</Label>
                  <p className="font-medium text-sm text-foreground capitalize">
                    {selectedAccomplishment.type}
                  </p>
                </div>
              </div>

              {selectedAccomplishment.proof_link && (
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Proof Link</Label>
                  <div>
                    <ProofLink
                      url={selectedAccomplishment.proof_link}
                      className="text-primary hover:underline inline-flex items-center gap-1.5 text-sm font-medium min-h-[40px]"
                    >
                      View Documentation <ExternalLink className="w-3.5 h-3.5" />
                    </ProofLink>
                  </div>
                </div>
              )}

              {selectedAccomplishment.status === "Pending" && (
                selectedAccomplishment.user_id === currentUser?.id ? (
                  <div className="p-3 bg-muted rounded-lg text-sm text-muted-foreground">
                    You cannot verify or reject your own accomplishment. Another organization administrator must review it.
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <Label>Accomplishment Comments (required for rejection)</Label>
                      <Textarea
                        placeholder="Add verification notes or a reason for rejection..."
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        disabled={verifyAccomplishment.isPending}
                        rows={3}
                      />
                    </div>
                    <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
                      <Button
                        variant="outline"
                        className="w-full sm:w-auto min-h-[44px]"
                        onClick={() => handleDialogChange(false)}
                        disabled={verifyAccomplishment.isPending}
                      >
                        Cancel
                      </Button>
                      <div className="flex flex-col sm:flex-row gap-2 flex-1">
                        <Button
                          className="w-full sm:flex-1 min-h-[44px]"
                          onClick={() => handleVerify("Verified")}
                          disabled={verifyAccomplishment.isPending}
                        >
                          {pendingAction === "Verified" ? (
                            <IpesSpinner inline success={verifyAccomplishment.success} className="w-4 h-4" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          Verify
                        </Button>
                        <Button
                          variant="destructive"
                          className="w-full sm:flex-1 min-h-[44px]"
                          onClick={() => handleVerify("Rejected")}
                          disabled={verifyAccomplishment.isPending || !reviewNotes.trim()}
                          title={!reviewNotes.trim() ? "Enter a rejection reason above first" : ""}
                        >
                          {pendingAction === "Rejected" ? (
                            <IpesSpinner inline success={verifyAccomplishment.success} className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          Reject
                        </Button>
                      </div>
                    </div>
                  </>
                )
              )}

              {selectedAccomplishment.status === "Verified" && selectedAccomplishment.comments && (
                <div className="p-3.5 bg-green-50 dark:bg-green-950/30 border border-green-200/70 dark:border-green-900 rounded-lg space-y-1">
                  <Label className="text-green-700 dark:text-green-400">Verification Notes</Label>
                  <p className="text-sm text-green-700 dark:text-green-300 break-words whitespace-pre-wrap">
                    {selectedAccomplishment.comments}
                  </p>
                </div>
              )}

              {selectedAccomplishment.status === "Rejected" && selectedAccomplishment.comments && (
                <div className="p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900 rounded-lg space-y-1">
                  <Label className="text-red-700 dark:text-red-400">Rejection Reason</Label>
                  <p className="text-sm text-red-700 dark:text-red-300 break-words whitespace-pre-wrap">
                    {selectedAccomplishment.comments}
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminAccomplishments;
