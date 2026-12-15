import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { useLoadingPhase, useSpinnerMutation } from "@/hooks/useSpinner";
import { ProofLink } from "@/components/ProofLink";
import { PaginationControls } from "@/components/PaginationControls";
import { useState } from "react";
import { useDebouncedValue } from "@mantine/hooks";
import {
  Trophy,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  Eye,
  MessageSquare,
  AlertCircle,
  RotateCcw
} from "lucide-react";
import { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

  const phase = useLoadingPhase(isLoading, !isError);
  const verifyAccomplishment = useSpinnerMutation(useVerifyAccomplishment());


  const getStatusColor = (status: string) => {
    // make status badges non-interactive and lighten on hover
    const base = "cursor-default transition-colors";
    switch (status) {
      case "Verified": return `${base} bg-green-100 text-green-700 hover:bg-green-200`;
      case "Pending": return `${base} bg-yellow-100 text-yellow-700 hover:bg-yellow-200`;
      case "Rejected": return `${base} bg-red-100 text-red-700 hover:bg-red-200`;
      default: return `${base} bg-muted text-muted-foreground hover:bg-muted/80`;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Verified": return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      case "Pending": return <Clock className="w-4 h-4 text-yellow-600" />;
      case "Rejected": return <XCircle className="w-4 h-4 text-red-600" />;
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Accomplishment Review</h1>
          <p className="text-muted-foreground">Verify and manage officer accomplishments</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-yellow-100 flex items-center justify-center">
                <Clock className="w-5 h-5 text-yellow-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{isError && accomplishments.length === 0 ? '-' : stats.pending}</p>
                <p className="text-sm text-muted-foreground">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{isError && accomplishments.length === 0 ? '-' : stats.verified}</p>
                <p className="text-sm text-muted-foreground">Verified</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center">
                <XCircle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{isError && accomplishments.length === 0 ? '-' : stats.rejected}</p>
                <p className="text-sm text-muted-foreground">Rejected</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Trophy className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{isError && accomplishments.length === 0 ? '-' : stats.total}</p>
                <p className="text-sm text-muted-foreground">Total</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs and Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <Tabs
              value={activeTab}
              onValueChange={(value) => {
                setActiveTab(value);
                setPage(1);
              }}
            >
              <TabsList>
                <TabsTrigger value="pending">Pending ({stats.pending})</TabsTrigger>
                <TabsTrigger value="verified">Verified</TabsTrigger>
                <TabsTrigger value="rejected">Rejected</TabsTrigger>
                <TabsTrigger value="all">All</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search..."
                  className="pl-10 w-64"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>
        </CardHeader>
        {isError && accomplishments.length > 0 && (
          <div className="mx-6 mb-4 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>Failed to update accomplishments. Showing previously loaded records.</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="h-7 text-xs">
              <RotateCcw className="w-3 h-3 mr-1" />
              Retry
            </Button>
          </div>
        )}
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Accomplishment</TableHead>
                <TableHead>Officer</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {phase ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    <IpesSpinner success={phase === "success"} className="w-6 h-6 mx-auto" />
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
                    <TableCell className="text-muted-foreground">{new Date(acc.date_completed).toLocaleDateString()}</TableCell>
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
          <PaginationControls
            page={page}
            pageSize={ACCOMPLISHMENTS_PAGE_SIZE}
            totalCount={totalFilteredCount}
            onPageChange={setPage}
            isLoading={isFetching}
          />
        </CardContent>
      </Card>

      {/* Review Dialog */}
      <Dialog open={selectedAccomplishment !== null} onOpenChange={handleDialogChange}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Review Accomplishment</DialogTitle>
          </DialogHeader>
          {selectedAccomplishment && (
            <div className="space-y-4 py-4">
              <div>
                <Label className="text-muted-foreground">Title</Label>
                <p className="font-medium">{selectedAccomplishment.title}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Description</Label>
                <p className="text-sm break-words whitespace-pre-wrap max-h-40 overflow-auto">{selectedAccomplishment.description}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Officer</Label>
                  <p className="font-medium">{selectedAccomplishment.user_name || 'Unknown Officer'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Type</Label>
                  <p className="font-medium capitalize">{selectedAccomplishment.type}</p>
                </div>
              </div>
              {selectedAccomplishment.proof_link && (
                <div>
                  <Label className="text-muted-foreground">Proof Link</Label>
                  <ProofLink
                    url={selectedAccomplishment.proof_link}
                    className="text-primary hover:underline flex items-center gap-1"
                  >
                    View Documentation <ExternalLink className="w-3 h-3" />
                  </ProofLink>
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
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={() => handleDialogChange(false)}
                        disabled={verifyAccomplishment.isPending}
                      >
                        Cancel
                      </Button>
                      <Button
                        className="flex-1"
                        onClick={() => handleVerify("Verified")}
                        disabled={verifyAccomplishment.isPending}
                      >
                        {pendingAction === "Verified" ? <IpesSpinner inline success={verifyAccomplishment.success} className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                        Verify
                      </Button>
                      <Button
                        variant="destructive"
                        className="flex-1"
                        onClick={() => handleVerify("Rejected")}
                        disabled={verifyAccomplishment.isPending || !reviewNotes.trim()}
                        title={!reviewNotes.trim() ? "Enter a rejection reason above first" : ""}
                      >
                        {pendingAction === "Rejected" ? <IpesSpinner inline success={verifyAccomplishment.success} className="w-4 h-4" /> : <XCircle className="w-4 h-4 mr-2" />}
                        Reject
                      </Button>
                    </div>
                  </>
                )
              )}

              {selectedAccomplishment.status === "Verified" && selectedAccomplishment.comments && (
                <div className="p-3 bg-green-50 rounded-lg">
                  <Label className="text-green-700">Verification Notes</Label>
                  <p className="text-sm text-green-600 break-words whitespace-pre-wrap max-h-40 overflow-auto">
                    {selectedAccomplishment.comments}
                  </p>
                </div>
              )}

              {selectedAccomplishment.status === "Rejected" && selectedAccomplishment.comments && (
                <div className="p-3 bg-red-50 rounded-lg">
                  <Label className="text-red-700">Rejection Reason</Label>
                  <p className="text-sm text-red-600 break-words whitespace-pre-wrap max-h-40 overflow-auto">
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
