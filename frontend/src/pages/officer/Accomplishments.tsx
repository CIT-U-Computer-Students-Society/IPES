import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { useSpinnerMutation } from "@/hooks/useSpinner";
import { ProofLink } from "@/components/ProofLink";
import { useState } from "react";
import {
  Trophy,
  Plus,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
  Pencil,
  AlertCircle,
  RotateCcw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useMyAccomplishments,
  useCreateAccomplishment,
  useUpdateAccomplishment,
  AccomplishmentCreate,
  Accomplishment,
} from "@/hooks/usePortfolio";
import { toast as sonnerToast } from "@/lib/notifications";
import { formatApiError } from "@/lib/api";

const getStatusBadge = (status: string) => {
  switch (status) {
    case "Verified":
      return (
        <span className="status-badge status-completed flex items-center gap-1 shrink-0">
          <CheckCircle2 className="w-3 h-3" />
          Verified
        </span>
      );
    case "Pending":
      return (
        <span className="status-badge status-pending flex items-center gap-1 shrink-0">
          <Clock className="w-3 h-3" />
          Pending
        </span>
      );
    case "Rejected":
      return (
        <span className="status-badge bg-destructive/10 text-destructive flex items-center gap-1 shrink-0">
          <XCircle className="w-3 h-3" />
          Rejected
        </span>
      );
    default:
      return null;
  }
};

const OfficerAccomplishments = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [newAccomplishment, setNewAccomplishment] = useState<AccomplishmentCreate>({
    title: "",
    description: "",
    type: "project",
    date_completed: new Date().toISOString().split("T")[0],
    proof_link: "",
  });
  const [editingAccomplishment, setEditingAccomplishment] = useState<Accomplishment | null>(null);
  const [originalAccomplishment, setOriginalAccomplishment] = useState<Accomplishment | null>(null);

  const {
    data: accomplishments = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useMyAccomplishments();
  const createAccomplishment = useSpinnerMutation(useCreateAccomplishment());
  const updateAccomplishment = useSpinnerMutation(useUpdateAccomplishment());
  const toast = ({ title, description, variant }: { title: string; description?: string; variant?: string }) => {
    if (variant === "destructive") {
      sonnerToast.error(title, { description });
    } else {
      sonnerToast.success(title, { description });
    }
  };

  // determine if the user has changed any editable fields compared to when the dialog opened
  const hasChanges =
    !!editingAccomplishment &&
    !!originalAccomplishment &&
    (editingAccomplishment.title !== originalAccomplishment.title ||
      editingAccomplishment.description !== originalAccomplishment.description ||
      editingAccomplishment.type !== originalAccomplishment.type ||
      editingAccomplishment.date_completed !== originalAccomplishment.date_completed ||
      (editingAccomplishment.proof_link || "") !== (originalAccomplishment.proof_link || ""));

  // filter accomplishments by status & search; promote Rejected items to top in All view
  const filteredAccomplishments = accomplishments
    .filter((a) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q || a.title.toLowerCase().includes(q) || a.description.toLowerCase().includes(q);
      if (activeTab === "all") return matchesSearch;
      return a.status.toLowerCase() === activeTab && matchesSearch;
    })
    .sort((a, b) => {
      if (activeTab === "all") {
        const aRej = a.status === "Rejected" ? 0 : 1;
        const bRej = b.status === "Rejected" ? 0 : 1;
        if (aRej !== bRej) return aRej - bRej;
      }
      return 0;
    });

  const stats = {
    pending: accomplishments.filter((a) => a.status === "Pending").length,
    verified: accomplishments.filter((a) => a.status === "Verified").length,
    rejected: accomplishments.filter((a) => a.status === "Rejected").length,
    total: accomplishments.length,
  };

  const handleSubmit = async () => {
    try {
      await createAccomplishment.mutateAsync(newAccomplishment);
      toast({
        title: "Success",
        description: "Accomplishment submitted successfully.",
      });
      setIsDialogOpen(false);
      setNewAccomplishment({
        title: "",
        description: "",
        type: "project",
        date_completed: new Date().toISOString().split("T")[0],
        proof_link: "",
      });
    } catch (err) {
      toast({
        title: "Error",
        description: formatApiError(err),
        variant: "destructive",
      });
    }
  };

  const formatLocalDateInput = (value?: string) => {
    if (value && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      return value.slice(0, 10);
    }
    const d = value ? new Date(value) : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const handleEdit = (accomplishment: Accomplishment) => {
    const formattedDate = formatLocalDateInput(accomplishment.date_completed);
    const editData = { ...accomplishment, date_completed: formattedDate };
    setEditingAccomplishment(editData);
    setOriginalAccomplishment(editData);
    setIsEditDialogOpen(true);
  };

  const handleEditDialogChange = (open: boolean) => {
    if (!open && updateAccomplishment.isPending) return;
    setIsEditDialogOpen(open);
    if (!open) {
      setEditingAccomplishment(null);
      setOriginalAccomplishment(null);
    }
  };

  const handleEditSubmit = async () => {
    if (!editingAccomplishment) return;
    try {
      await updateAccomplishment.mutateAsync({
        id: editingAccomplishment.id,
        data: {
          title: editingAccomplishment.title,
          description: editingAccomplishment.description,
          type: editingAccomplishment.type,
          date_completed: editingAccomplishment.date_completed,
          proof_link: editingAccomplishment.proof_link,
        },
      });
      toast({
        title: "Success",
        description: "Accomplishment updated successfully.",
      });
      setIsEditDialogOpen(false);
      setEditingAccomplishment(null);
      setOriginalAccomplishment(null);
    } catch (err) {
      toast({
        title: "Error",
        description: formatApiError(err),
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in">
      {/* Header + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="page-header mb-0">
          <h1 className="page-title">My Accomplishments</h1>
          <p className="page-description">Track and showcase your contributions</p>
        </div>

        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => !createAccomplishment.isPending && setIsDialogOpen(open)}
        >
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto min-h-[44px]">
              <Plus className="w-4 h-4" />
              Add Accomplishment
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Add New Accomplishment</DialogTitle>
              <DialogDescription>Submit your accomplishment for verification</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  placeholder="e.g., Led Research Week 2025"
                  value={newAccomplishment.title}
                  onChange={(e) =>
                    setNewAccomplishment((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="min-h-[44px] text-base sm:text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="type">Type</Label>
                <Select
                  value={newAccomplishment.type}
                  onValueChange={(val) =>
                    setNewAccomplishment((prev) => ({
                      ...prev,
                      type: val as Accomplishment["type"],
                    }))
                  }
                  classNames={{ input: "min-h-[44px] text-base sm:text-sm" }}
                >
                  <SelectTrigger id="type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="award">Award</SelectItem>
                    <SelectItem value="certification">Certification</SelectItem>
                    <SelectItem value="project">Project</SelectItem>
                    <SelectItem value="training">Training</SelectItem>
                    <SelectItem value="presentation">Presentation</SelectItem>
                    <SelectItem value="publication">Publication</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="date_completed">Date Completed</Label>
                <Input
                  id="date_completed"
                  type="date"
                  value={newAccomplishment.date_completed}
                  onChange={(e) =>
                    setNewAccomplishment((prev) => ({ ...prev, date_completed: e.target.value }))
                  }
                  className="min-h-[44px] text-base sm:text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  placeholder="Describe your accomplishment..."
                  value={newAccomplishment.description}
                  onChange={(e) =>
                    setNewAccomplishment((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="min-h-[100px] text-base sm:text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="proof">Proof Link (optional)</Label>
                <Input
                  id="proof"
                  placeholder="https://..."
                  value={newAccomplishment.proof_link}
                  onChange={(e) =>
                    setNewAccomplishment((prev) => ({ ...prev, proof_link: e.target.value }))
                  }
                  className="min-h-[44px] text-base sm:text-sm"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={createAccomplishment.isPending}
                onClick={() => setIsDialogOpen(false)}
                className="min-h-[44px] w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={createAccomplishment.isPending}
                className="min-h-[44px] w-full sm:w-auto"
              >
                {createAccomplishment.isPending ? (
                  <IpesSpinner
                    inline
                    success={createAccomplishment.success}
                    className="w-4 h-4"
                  />
                ) : null}
                Submit
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={isEditDialogOpen} onOpenChange={handleEditDialogChange}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {editingAccomplishment?.status === "Rejected"
                  ? "Resubmit Accomplishment"
                  : "Edit Accomplishment"}
              </DialogTitle>
              <DialogDescription>
                {editingAccomplishment?.status === "Rejected"
                  ? "Address the feedback below and resubmit for verification."
                  : "Update your accomplishment details"}
              </DialogDescription>
            </DialogHeader>
            {editingAccomplishment?.status === "Rejected" && (
              <div className="mb-3 p-3 bg-destructive/10 border border-destructive/20 rounded-lg flex gap-2.5">
                <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium text-destructive">Rejected</p>
                  <p className="text-xs text-destructive/90 leading-relaxed break-words">
                    Reason: {editingAccomplishment.comments || "No feedback provided."}
                  </p>
                  <p className="text-[10px] text-destructive/70 mt-1 uppercase tracking-wider font-semibold">
                    Resubmitting will reset the status to Pending
                  </p>
                </div>
              </div>
            )}
            {editingAccomplishment && (
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-title">Title</Label>
                  <Input
                    id="edit-title"
                    placeholder="e.g., Led Research Week 2025"
                    value={editingAccomplishment.title}
                    onChange={(e) =>
                      setEditingAccomplishment((prev) =>
                        prev ? { ...prev, title: e.target.value } : null
                      )
                    }
                    className="min-h-[44px] text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-type">Type</Label>
                  <Select
                    value={editingAccomplishment.type}
                    onValueChange={(val) =>
                      setEditingAccomplishment((prev) =>
                        prev ? { ...prev, type: val as Accomplishment["type"] } : null
                      )
                    }
                    classNames={{ input: "min-h-[44px] text-base sm:text-sm" }}
                  >
                    <SelectTrigger id="edit-type">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="award">Award</SelectItem>
                      <SelectItem value="certification">Certification</SelectItem>
                      <SelectItem value="project">Project</SelectItem>
                      <SelectItem value="training">Training</SelectItem>
                      <SelectItem value="presentation">Presentation</SelectItem>
                      <SelectItem value="publication">Publication</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-date">Date Completed</Label>
                  <Input
                    id="edit-date"
                    type="date"
                    value={editingAccomplishment.date_completed}
                    onChange={(e) =>
                      setEditingAccomplishment((prev) =>
                        prev ? { ...prev, date_completed: e.target.value } : null
                      )
                    }
                    className="min-h-[44px] text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-description">Description</Label>
                  <Textarea
                    id="edit-description"
                    placeholder="Describe your accomplishment..."
                    value={editingAccomplishment.description}
                    onChange={(e) =>
                      setEditingAccomplishment((prev) =>
                        prev ? { ...prev, description: e.target.value } : null
                      )
                    }
                    className="min-h-[100px] text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-proof">Proof Link (optional)</Label>
                  <Input
                    id="edit-proof"
                    placeholder="https://..."
                    value={editingAccomplishment.proof_link || ""}
                    onChange={(e) =>
                      setEditingAccomplishment((prev) =>
                        prev ? { ...prev, proof_link: e.target.value } : null
                      )
                    }
                    className="min-h-[44px] text-base sm:text-sm"
                  />
                </div>
              </div>
            )}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={updateAccomplishment.isPending}
                onClick={() => setIsEditDialogOpen(false)}
                className="min-h-[44px] w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                onClick={handleEditSubmit}
                disabled={updateAccomplishment.isPending || !hasChanges}
                className="min-h-[44px] w-full sm:w-auto"
              >
                {updateAccomplishment.isPending ? (
                  <IpesSpinner
                    inline
                    success={updateAccomplishment.success}
                    className="w-4 h-4"
                  />
                ) : editingAccomplishment?.status === "Rejected" ? (
                  <RotateCcw className="w-4 h-4" />
                ) : null}
                {editingAccomplishment?.status === "Rejected" ? "Resubmit" : "Update"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Compact 3-column summary strip (stays compact on phone) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="bg-card rounded-xl p-3 sm:p-4 shadow-card border border-border/60">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-success/10 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-success" />
            </div>
            <div className="min-w-0">
              <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">
                {isError && accomplishments.length === 0 ? "-" : stats.verified}
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground truncate">Verified</p>
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl p-3 sm:p-4 shadow-card border border-border/60">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-warning/10 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-warning" />
            </div>
            <div className="min-w-0">
              <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">
                {isError && accomplishments.length === 0 ? "-" : stats.pending}
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground truncate">Pending</p>
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl p-3 sm:p-4 shadow-card border border-border/60">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">
                {isError && accomplishments.length === 0 ? "-" : stats.total}
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground truncate">Total</p>
            </div>
          </div>
        </div>
      </div>

      {/* Accomplishments Review Queue */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {/* Responsive M3 Toolbar: Full-width search + horizontally scrollable status tabs */}
        <div className="p-3 sm:p-4 border-b border-border flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="relative w-full md:w-72 md:order-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none z-10" />
            <Input
              placeholder="Search accomplishments..."
              className="pl-10 min-h-[44px] text-base sm:text-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search accomplishments"
            />
          </div>

          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full md:w-auto min-w-0 md:order-1"
          >
            <TabsList className="flex-nowrap overflow-x-auto no-scrollbar w-full md:w-auto max-w-full">
              <TabsTrigger value="all" className="shrink-0 whitespace-nowrap min-h-[40px]">
                All ({stats.total})
              </TabsTrigger>
              <TabsTrigger value="pending" className="shrink-0 whitespace-nowrap min-h-[40px]">
                Pending ({stats.pending})
              </TabsTrigger>
              <TabsTrigger value="verified" className="shrink-0 whitespace-nowrap min-h-[40px]">
                Verified ({stats.verified})
              </TabsTrigger>
              <TabsTrigger value="rejected" className="shrink-0 whitespace-nowrap min-h-[40px]">
                Rejected ({stats.rejected})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {isError && accomplishments.length > 0 && (
          <div className="mx-3 sm:mx-4 my-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <span>Failed to update accomplishments. Showing previously loaded records.</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="min-h-[36px] text-xs w-full sm:w-auto shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </Button>
          </div>
        )}

        <div className="divide-y divide-border">
          {isLoading ? (
            <div className="p-8 flex justify-center text-muted-foreground">
              <IpesSpinner className="w-8 h-8" />
            </div>
          ) : isError && accomplishments.length === 0 ? (
            <div className="p-6 sm:p-8 text-center flex flex-col items-center justify-center space-y-3">
              <AlertCircle className="w-8 h-8 text-destructive" />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Failed to load accomplishments</p>
                <p className="text-sm text-muted-foreground">{formatApiError(error)}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetch()} className="min-h-[44px]">
                <RotateCcw className="w-4 h-4" />
                Retry
              </Button>
            </div>
          ) : accomplishments.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">No accomplishments found.</div>
          ) : filteredAccomplishments.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              No {activeTab} accomplishments found.
            </div>
          ) : (
            filteredAccomplishments.map((item) => {
              const isRejected = item.status === "Rejected";

              return (
                <div
                  key={item.id}
                  className={`p-4 transition-colors ${
                    isRejected
                      ? "bg-destructive/[0.03] border-l-4 border-l-destructive"
                      : "hover:bg-muted/30"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <h3 className="font-semibold text-foreground break-words">{item.title}</h3>
                        {getStatusBadge(item.status)}
                      </div>

                      <p className="text-sm text-muted-foreground mb-2.5 break-words leading-relaxed">
                        {item.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                        <span>{new Date(item.date_completed).toLocaleDateString()}</span>
                        <span className="capitalize px-2 py-0.5 rounded-full bg-secondary/50 text-secondary-foreground">
                          {item.type}
                        </span>
                        {item.proof_link && (
                          <ProofLink
                            url={item.proof_link}
                            className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            View proof
                          </ProofLink>
                        )}
                      </div>

                      {isRejected && (
                        <div className="mt-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                          <p className="text-xs sm:text-sm text-destructive break-words">
                            {item.comments ? `Reason: ${item.comments}` : "No feedback provided."}
                          </p>
                        </div>
                      )}

                      {item.status === "Verified" && item.comments && (
                        <div className="mt-3 p-2.5 rounded-lg bg-success/10 border border-success/20">
                          <p className="text-xs sm:text-sm text-success break-words">
                            Notes: {item.comments}
                          </p>
                        </div>
                      )}
                    </div>

                    {item.status === "Pending" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(item)}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] shrink-0"
                      >
                        <Pencil className="w-4 h-4" />
                        Edit
                      </Button>
                    )}

                    {isRejected && (
                      <Button
                        size="sm"
                        onClick={() => handleEdit(item)}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] shrink-0"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Edit & Resubmit
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="bg-muted/50 rounded-xl p-4">
        <p className="text-xs sm:text-sm text-muted-foreground text-center leading-relaxed">
          Verified accomplishments will be visible to evaluators. Make sure to provide accurate
          information and valid proof links.
        </p>
      </div>
    </div>
  );
};

export default OfficerAccomplishments;
