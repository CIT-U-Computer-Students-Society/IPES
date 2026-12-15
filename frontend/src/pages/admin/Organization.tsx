import { formatApiError } from "@/lib/api";
import { useMemo, useReducer, useState } from "react";
import {
  Building2,
  Plus,
  Search,
  MoreHorizontal,
  Users,
  Edit,
  Trash2,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  Layers,
  BadgeCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  usePendingJoinRequests,
  useApproveJoinRequest,
  useRejectJoinRequest,
  useOrganizationUnits,
  usePositionTypes,
  useUnitTypes,
  useCreatePositionType,
  useCreateUnitType,
  useCreateOrganizationUnit,
  useDeleteOrganizationUnit,
  useDeletePositionType,
  useDeleteUnitType,
  useUpdateOrganizationUnit,
  useUpdateUnitType,
  useUpdatePositionType,
} from "@/hooks/useOrganizations";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import { toast as sonnerToast } from "@/lib/notifications";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  initialOrgModalState,
  organizationModalReducer,
} from "./organizationModalReducer";
import type { OrganizationUnit } from "@/hooks/organizations/types";

const AdminOrganization = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("all");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [modal, dispatch] = useReducer(organizationModalReducer, initialOrgModalState);

  const { activeOrganizationId } = useOrganizationState();
  const { data: pendingRequests, isLoading: isLoadingRequests } = usePendingJoinRequests(activeOrganizationId ?? undefined);
  const { data: realUnits } = useOrganizationUnits(activeOrganizationId ?? undefined);
  const { data: realPositions } = usePositionTypes(activeOrganizationId ?? undefined);
  const { data: realUnitTypes } = useUnitTypes(activeOrganizationId ?? undefined);

  // --- Mutations ---
  const createPositionMutation = useCreatePositionType();
  const updatePositionMutation = useUpdatePositionType();
  const deletePositionMutation = useDeletePositionType();

  const createUnitTypeMutation = useCreateUnitType();
  const updateUnitTypeMutation = useUpdateUnitType();
  const deleteUnitTypeMutation = useDeleteUnitType();

  const createUnitMutation = useCreateOrganizationUnit();
  const updateUnitMutation = useUpdateOrganizationUnit();
  const deleteUnitMutation = useDeleteOrganizationUnit();

  const approveMutation = useApproveJoinRequest();
  const rejectMutation = useRejectJoinRequest();

  const toast = ({ title, description, variant }: { title: string; description?: string; variant?: string }) => {
    if (variant === "destructive") {
      sonnerToast.error(title, { description });
    } else {
      sonnerToast.success(title, { description });
    }
  };

  // --- Handlers: Create ---
  const handleCreatePositionType = () => {
    if (modal.kind !== "createPosition" || !modal.name || !modal.rank) return;
    createPositionMutation.mutate({
      name: modal.name,
      rank: parseInt(modal.rank, 10),
    }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Success", description: "Position Type created successfully." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  const handleCreateUnitType = () => {
    if (modal.kind !== "createUnitType" || !modal.name) return;
    createUnitTypeMutation.mutate({
      name: modal.name,
    }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Success", description: "Unit Type defined successfully." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  const handleCreateUnit = () => {
    if (modal.kind !== "createUnit" || !modal.name || !modal.typeId) return;
    createUnitMutation.mutate({
      name: modal.name,
      description: modal.description,
      type_id: parseInt(modal.typeId, 10),
    }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Success", description: "Organization Unit created successfully." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  // --- Handlers: Edit ---
  const handleUpdateUnit = () => {
    if (modal.kind !== "editUnit" || !modal.name) return;
    updateUnitMutation.mutate({
      id: modal.id,
      data: {
        name: modal.name,
        description: modal.description,
        type_id: modal.typeId ? parseInt(modal.typeId, 10) : undefined,
      },
    }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Success", description: "Unit updated successfully." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  const handleUpdateUnitType = () => {
    if (modal.kind !== "editUnitType" || !modal.name) return;
    updateUnitTypeMutation.mutate({
      id: modal.id,
      data: { name: modal.name },
    }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Success", description: "Unit Type updated successfully." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  const handleUpdatePosition = () => {
    if (modal.kind !== "editPosition" || !modal.name || !modal.rank) return;
    updatePositionMutation.mutate({
      id: modal.id,
      data: { name: modal.name, rank: parseInt(modal.rank, 10) },
    }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Success", description: "Position updated successfully." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  // --- Handlers: Delete ---
  const confirmDeleteUnit = () => {
    if (modal.kind !== "deleteUnit") return;
    deleteUnitMutation.mutate(modal.id, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Unit Deleted", description: "The unit has been removed." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  const confirmDeleteUnitType = () => {
    if (modal.kind !== "deleteUnitType") return;
    deleteUnitTypeMutation.mutate(modal.id, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Type Deleted", description: "The unit type has been removed." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  const confirmDeletePosition = () => {
    if (modal.kind !== "deletePosition") return;
    deletePositionMutation.mutate(modal.id, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({ title: "Position Deleted", description: "The position type has been removed." });
      },
      onError: (err) => {
        toast({ title: "Error", description: formatApiError(err), variant: "destructive" });
      },
    });
  };

  // --- Handlers: Approvals ---
  const handleApproveConfirm = () => {
    if (modal.kind !== "approveJoinRequest" || !modal.unitId || !modal.positionId) return;

    approveMutation.mutate({
      id: modal.id,
      unit_id: parseInt(modal.unitId, 10),
      position_id: parseInt(modal.positionId, 10),
      role: modal.role,
    }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({
          title: "Request Approved",
          description: "Member has been successfully added to the organization.",
        });
      },
      onError: (err) => {
        toast({
          title: "Approval Failed",
          description: formatApiError(err),
          variant: "destructive",
        });
      },
    });
  };

  const handleRejectConfirm = () => {
    if (modal.kind !== "rejectJoinRequest") return;
    rejectMutation.mutate({ id: modal.id }, {
      onSuccess: () => {
        dispatch({ type: "CLOSE" });
        toast({
          title: "Request Rejected",
          description: "The join request was successfully rejected.",
        });
      },
      onError: (err) => {
        toast({
          title: "Rejection Failed",
          description: formatApiError(err),
          variant: "destructive",
        });
      },
    });
  };

  const filteredUnits = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return (realUnits || []).filter((unit) => {
      const matchesSearch =
        !query ||
        unit.name.toLowerCase().includes(query) ||
        (unit.description || "").toLowerCase().includes(query);
      const matchesType =
        selectedTypeFilter === "all" ||
        (selectedTypeFilter === "uncategorized"
          ? !unit.type_id || !realUnitTypes?.some((ut) => ut.id === unit.type_id)
          : unit.type_id?.toString() === selectedTypeFilter);
      return matchesSearch && matchesType;
    });
  }, [realUnits, realUnitTypes, searchQuery, selectedTypeFilter]);

  const groupedUnits = useMemo(() => {
    const groups: { key: string; name: string; units: OrganizationUnit[] }[] = [];
    const matchedIds = new Set<number>();

    for (const ut of realUnitTypes || []) {
      const unitsInType = filteredUnits.filter((u) => u.type_id === ut.id);
      if (unitsInType.length > 0) {
        unitsInType.forEach((u) => matchedIds.add(u.id));
        groups.push({ key: `type-${ut.id}`, name: ut.name, units: unitsInType });
      }
    }

    const uncategorized = filteredUnits.filter((u) => !matchedIds.has(u.id));
    if (uncategorized.length > 0) {
      groups.push({ key: "uncategorized", name: "Uncategorized", units: uncategorized });
    }

    return groups;
  }, [filteredUnits, realUnitTypes]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const approvingRequest =
    modal.kind === "approveJoinRequest"
      ? pendingRequests?.find((r) => r.id === modal.id)
      : undefined;

  const rejectingRequest =
    modal.kind === "rejectJoinRequest"
      ? pendingRequests?.find((r) => r.id === modal.id)
      : undefined;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Organization Structure</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage units, positions, and memberships
          </p>
        </div>

        {/* Mobile contextual + Add dropdown (< sm) */}
        <div className="sm:hidden shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="gradient-hero text-primary-foreground min-h-[44px] px-3.5">
                <Plus className="w-4 h-4" />
                <span>Add</span>
                <ChevronDown className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="min-h-[44px]"
                onClick={() => dispatch({ type: "OPEN_CREATE_UNIT" })}
              >
                <Users className="w-4 h-4 mr-2" />
                Add Unit
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-[44px]"
                onClick={() => dispatch({ type: "OPEN_CREATE_UNIT_TYPE" })}
              >
                <Layers className="w-4 h-4 mr-2" />
                Add Unit Type
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-[44px]"
                onClick={() => dispatch({ type: "OPEN_CREATE_POSITION" })}
              >
                <BadgeCheck className="w-4 h-4 mr-2" />
                Add Position Type
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Direct creation toolbar (sm+ / tablet / desktop) */}
        <div className="hidden sm:flex items-center gap-2 flex-wrap justify-end shrink-0">
          <Button
            variant="outline"
            className="min-h-[40px]"
            onClick={() => dispatch({ type: "OPEN_CREATE_POSITION" })}
          >
            <Plus className="w-4 h-4" />
            Add Position Type
          </Button>
          <Button
            variant="outline"
            className="min-h-[40px]"
            onClick={() => dispatch({ type: "OPEN_CREATE_UNIT_TYPE" })}
          >
            <Plus className="w-4 h-4" />
            Add Unit Type
          </Button>
          <Button
            className="gradient-hero text-primary-foreground min-h-[40px]"
            onClick={() => dispatch({ type: "OPEN_CREATE_UNIT" })}
          >
            <Plus className="w-4 h-4" />
            Add Unit
          </Button>
        </div>
      </div>

      {/* Compact M3 Organization Summary Strip */}
      <Card>
        <CardContent className="p-3.5 sm:p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg gradient-hero flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-primary-foreground" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-foreground truncate">
                  Organization Overview
                </h2>
                <p className="text-xs text-muted-foreground truncate">
                  Manage your structural hierarchies
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 sm:gap-6 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-border">
              <div className="text-center sm:text-right">
                <p className="text-lg sm:text-xl font-bold text-foreground tabular-nums leading-tight">
                  {realUnits?.length || 0}
                </p>
                <p className="text-[11px] sm:text-xs text-muted-foreground">Units</p>
              </div>
              <div className="text-center sm:text-right">
                <p className="text-lg sm:text-xl font-bold text-foreground tabular-nums leading-tight">
                  {realPositions?.length || 0}
                </p>
                <p className="text-[11px] sm:text-xs text-muted-foreground">Positions</p>
              </div>
              <div className="text-center sm:text-right">
                <p className="text-lg sm:text-xl font-bold text-foreground tabular-nums leading-tight">
                  {pendingRequests?.length || 0}
                </p>
                <p className="text-[11px] sm:text-xs text-muted-foreground">Pending</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="structure" className="space-y-4 sm:space-y-5">
        <TabsList className="w-full sm:w-auto !flex !flex-nowrap overflow-x-auto no-scrollbar gap-1">
          <TabsTrigger
            value="structure"
            className="flex-auto sm:flex-none min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 text-xs sm:text-sm whitespace-nowrap"
          >
            Structure &amp; Members
          </TabsTrigger>
          <TabsTrigger
            value="requests"
            className="flex-auto sm:flex-none min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 text-xs sm:text-sm whitespace-nowrap"
          >
            <span>Join Requests</span>
            {pendingRequests && pendingRequests.length > 0 && (
              <Badge
                variant="destructive"
                className="ml-1.5 px-1.5 py-0.5 text-[10px] min-w-[20px] rounded-full inline-flex items-center justify-center"
              >
                {pendingRequests.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="structure" className="space-y-4 sm:space-y-6">
          {/* Portrait tablet (md:) 2-column split: Grouped Units + Definitions */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* LEFT COLUMN: Search, Type Filter & Grouped Units */}
            <div className="md:col-span-7 lg:col-span-8 space-y-4 min-w-0">
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <Input
                    placeholder="Search units..."
                    className="pl-10 pr-10 min-h-[44px]"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear unit search"
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {realUnitTypes && realUnitTypes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter units by type">
                    <button
                      type="button"
                      onClick={() => setSelectedTypeFilter("all")}
                      className={`px-3 min-h-[36px] rounded-full text-xs font-medium transition-colors border ${
                        selectedTypeFilter === "all"
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/60"
                      }`}
                    >
                      All Types ({realUnits?.length || 0})
                    </button>
                    {realUnitTypes.map((ut) => {
                      const count = (realUnits || []).filter((u) => u.type_id === ut.id).length;
                      const active = selectedTypeFilter === ut.id.toString();
                      return (
                        <button
                          key={ut.id}
                          type="button"
                          onClick={() => setSelectedTypeFilter(ut.id.toString())}
                          className={`px-3 min-h-[36px] rounded-full text-xs font-medium transition-colors border ${
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/60"
                          }`}
                        >
                          {ut.name} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {groupedUnits.length === 0 ? (
                  <Card>
                    <CardContent className="p-6 text-center">
                      <p className="text-sm text-muted-foreground">No units found.</p>
                    </CardContent>
                  </Card>
                ) : (
                  groupedUnits.map((group) => {
                    const isExpanded = searchQuery.trim().length > 0 || !collapsedGroups[group.key];
                    return (
                      <div
                        key={group.key}
                        className="rounded-xl border border-border bg-card overflow-hidden shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.key)}
                          aria-expanded={isExpanded}
                          className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] bg-muted/35 hover:bg-muted/60 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                            )}
                            <span className="font-semibold text-sm sm:text-base text-foreground truncate">
                              {group.name}
                            </span>
                          </div>
                          <Badge variant="secondary" className="shrink-0">
                            {group.units.length} {group.units.length === 1 ? "unit" : "units"}
                          </Badge>
                        </button>

                        {isExpanded && (
                          <div className="divide-y divide-border">
                            {group.units.map((unit) => (
                              <div
                                key={unit.id}
                                className="flex items-center justify-between gap-3 px-3.5 sm:px-4 py-3 hover:bg-muted/20 transition-colors"
                              >
                                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                                    <Users className="w-4 h-4 text-primary" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <h3 className="font-medium text-sm sm:text-base text-foreground break-words leading-snug">
                                      {unit.name}
                                    </h3>
                                    <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 break-words">
                                      {unit.description || "No description provided"}
                                    </p>
                                    {typeof unit.members_count === "number" && (
                                      <p className="text-[11px] text-muted-foreground mt-1">
                                        {unit.members_count}{" "}
                                        {unit.members_count === 1 ? "member" : "members"}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="shrink-0">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9"
                                        aria-label={`Actions for ${unit.name}`}
                                      >
                                        <MoreHorizontal className="w-4 h-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem
                                        className="min-h-[40px]"
                                        onClick={() => dispatch({ type: "OPEN_EDIT_UNIT", unit })}
                                      >
                                        <Edit className="w-4 h-4 mr-2" />
                                        Edit Unit
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        className={`min-h-[40px] text-destructive ${
                                          unit.members_count && unit.members_count > 0
                                            ? "opacity-50 cursor-not-allowed"
                                            : ""
                                        }`}
                                        onClick={(e) => {
                                          if (unit.members_count && unit.members_count > 0) {
                                            e.preventDefault();
                                            toast({
                                              title: "Cannot Delete Unit",
                                              description: `This unit currently has ${unit.members_count} active member(s). Please reassign or remove them before deleting.`,
                                              variant: "destructive",
                                            });
                                          } else {
                                            dispatch({ type: "OPEN_DELETE_UNIT", id: unit.id });
                                          }
                                        }}
                                      >
                                        <Trash2 className="w-4 h-4 mr-2" />
                                        Delete Unit
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Unit Types & Position Types */}
            <div className="md:col-span-5 lg:col-span-4 space-y-5 min-w-0">
              {/* Unit Types Card */}
              <Card>
                <CardHeader className="p-4 sm:p-5 pb-2">
                  <CardTitle className="text-base sm:text-lg">Unit Types</CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-5 pt-2">
                  <div className="divide-y divide-border">
                    {!realUnitTypes || realUnitTypes.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        No Unit Types defined.
                      </p>
                    ) : (
                      realUnitTypes.map((ut) => (
                        <div
                          key={ut.id}
                          className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0"
                        >
                          <p className="font-medium text-sm text-foreground min-w-0 flex-1 break-words">
                            {ut.name}
                          </p>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit unit type ${ut.name}`}
                              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 text-muted-foreground hover:text-foreground hover:bg-muted"
                              onClick={() => dispatch({ type: "OPEN_EDIT_UNIT_TYPE", unitType: ut })}
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete unit type ${ut.name}`}
                              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 text-destructive outline-none border-none hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => dispatch({ type: "OPEN_DELETE_UNIT_TYPE", id: ut.id })}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Position Types Card */}
              <Card>
                <CardHeader className="p-4 sm:p-5 pb-2">
                  <CardTitle className="text-base sm:text-lg">Position Types</CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-5 pt-2">
                  <div className="divide-y divide-border">
                    {!realPositions || realPositions.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        No Position Types defined.
                      </p>
                    ) : (
                      [...realPositions]
                        .sort((a, b) => b.rank - a.rank)
                        .map((pos) => (
                          <div
                            key={pos.id}
                            className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-sm text-foreground break-words">
                                {pos.name}
                              </p>
                              <Badge variant="secondary" className="mt-1">
                                Weight: {pos.rank}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Edit position type ${pos.name}`}
                                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 text-muted-foreground hover:text-foreground hover:bg-muted"
                                onClick={() => dispatch({ type: "OPEN_EDIT_POSITION", position: pos })}
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Delete position type ${pos.name}`}
                                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 text-destructive outline-none border-none hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => dispatch({ type: "OPEN_DELETE_POSITION", id: pos.id })}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="requests" className="space-y-4 sm:space-y-6">
          <Card>
            <CardHeader className="p-4 sm:p-6 pb-3">
              <CardTitle className="text-lg">Pending Join Requests</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-2">
              {isLoadingRequests ? (
                <p className="text-sm text-muted-foreground">Loading pending requests...</p>
              ) : !pendingRequests || pendingRequests.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No pending requests at this time.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between p-4 border border-border rounded-xl gap-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground break-words">
                          {req.user_first_name} {req.user_last_name}
                        </p>
                        <p className="text-sm text-muted-foreground break-all mt-0.5">
                          {req.user_email}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Requested: {new Date(req.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                        <Button
                          size="sm"
                          className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px]"
                          onClick={() => dispatch({ type: "OPEN_APPROVE_JOIN_REQUEST", id: req.id })}
                          disabled={approveMutation.isPending}
                        >
                          <Check className="w-4 h-4" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => dispatch({ type: "OPEN_REJECT_JOIN_REQUEST", id: req.id })}
                          disabled={rejectMutation.isPending}
                        >
                          <X className="w-4 h-4" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* --- CREATE DIALOGS (shared across mobile + Add menu and sm+ buttons) --- */}

      {/* Add Position Type Dialog */}
      <Dialog
        open={modal.kind === "createPosition"}
        onOpenChange={(open) => {
          if (!open && !createPositionMutation.isPending) dispatch({ type: "CLOSE" });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Position Type</DialogTitle>
            <DialogDescription>
              Define a new role that users can hold within the organization.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Position Name</Label>
              <Input
                placeholder="e.g., Director"
                className="min-h-[44px]"
                value={modal.kind === "createPosition" ? modal.name : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Rank Level (1-100)</Label>
              <Input
                type="number"
                min="1"
                max="100"
                placeholder="5"
                className="min-h-[44px]"
                value={modal.kind === "createPosition" ? modal.rank : "5"}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "rank", value: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                1 represents the highest rank. Higher numbers indicate lower ranks.
              </p>
            </div>
            <Button
              className="w-full min-h-[44px]"
              onClick={handleCreatePositionType}
              disabled={
                modal.kind !== "createPosition" ||
                !modal.name ||
                !modal.rank ||
                createPositionMutation.isPending
              }
            >
              Create Position Type
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Unit Type Dialog */}
      <Dialog
        open={modal.kind === "createUnitType"}
        onOpenChange={(open) => {
          if (!open && !createUnitTypeMutation.isPending) dispatch({ type: "CLOSE" });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Unit Type</DialogTitle>
            <DialogDescription>
              Define top-level categories for organization units. (e.g., &apos;Department&apos;, &apos;Commission&apos;)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Unit Type Name</Label>
              <Input
                placeholder="e.g., Committee"
                className="min-h-[44px]"
                value={modal.kind === "createUnitType" ? modal.name : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })}
              />
            </div>
            <Button
              className="w-full min-h-[44px]"
              onClick={handleCreateUnitType}
              disabled={
                modal.kind !== "createUnitType" ||
                !modal.name ||
                createUnitTypeMutation.isPending
              }
            >
              Create Unit Type
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Unit Dialog */}
      <Dialog
        open={modal.kind === "createUnit"}
        onOpenChange={(open) => {
          if (!open && !createUnitMutation.isPending) dispatch({ type: "CLOSE" });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Organization Unit</DialogTitle>
            <DialogDescription>
              Create a new operational branch within your organization. Requires a predefined Unit Type.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Unit Name</Label>
              <Input
                placeholder="e.g., Committee on Education"
                className="min-h-[44px]"
                value={modal.kind === "createUnit" ? modal.name : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Description (Optional)</Label>
              <Input
                placeholder="Brief description..."
                className="min-h-[44px]"
                value={modal.kind === "createUnit" ? modal.description : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "description", value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Unit Type</Label>
              <Select
                classNames={{ input: "min-h-[44px]" }}
                value={modal.kind === "createUnit" ? modal.typeId : ""}
                onValueChange={(val) => dispatch({ type: "SET_FIELD", field: "typeId", value: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {realUnitTypes?.length === 0 && (
                    <SelectItem value="none" disabled>
                      No Unit Types defined yet.
                    </SelectItem>
                  )}
                  {realUnitTypes?.map((ut) => (
                    <SelectItem key={ut.id} value={ut.id.toString()}>
                      {ut.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              className="w-full min-h-[44px]"
              onClick={handleCreateUnit}
              disabled={
                modal.kind !== "createUnit" ||
                !modal.name ||
                !modal.typeId ||
                createUnitMutation.isPending
              }
            >
              Create Unit
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* --- INLINE EDIT DIALOGS --- */}

      {/* Edit Unit Dialog */}
      <Dialog
        open={modal.kind === "editUnit"}
        onOpenChange={(val) => !val && !updateUnitMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Organization Unit</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Unit Name</Label>
              <Input
                className="min-h-[44px]"
                value={modal.kind === "editUnit" ? modal.name : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Input
                className="min-h-[44px]"
                value={modal.kind === "editUnit" ? modal.description : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "description", value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Unit Type</Label>
              <Select
                classNames={{ input: "min-h-[44px]" }}
                value={modal.kind === "editUnit" ? modal.typeId : ""}
                onValueChange={(val) => dispatch({ type: "SET_FIELD", field: "typeId", value: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {realUnitTypes?.map((ut) => (
                    <SelectItem key={ut.id} value={ut.id.toString()}>
                      {ut.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={() => dispatch({ type: "CLOSE" })}
              disabled={updateUnitMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={handleUpdateUnit}
              disabled={
                modal.kind !== "editUnit" ||
                !modal.name ||
                !modal.typeId ||
                updateUnitMutation.isPending
              }
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Unit Type Dialog */}
      <Dialog
        open={modal.kind === "editUnitType"}
        onOpenChange={(val) => !val && !updateUnitTypeMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Unit Type</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Unit Type Name</Label>
              <Input
                className="min-h-[44px]"
                value={modal.kind === "editUnitType" ? modal.name : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={() => dispatch({ type: "CLOSE" })}
              disabled={updateUnitTypeMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={handleUpdateUnitType}
              disabled={modal.kind !== "editUnitType" || !modal.name || updateUnitTypeMutation.isPending}
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Position Dialog */}
      <Dialog
        open={modal.kind === "editPosition"}
        onOpenChange={(val) => !val && !updatePositionMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Position Type</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Position Name</Label>
              <Input
                className="min-h-[44px]"
                value={modal.kind === "editPosition" ? modal.name : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "name", value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Rank Level (1-100)</Label>
              <Input
                type="number"
                min="1"
                max="100"
                className="min-h-[44px]"
                value={modal.kind === "editPosition" ? modal.rank : ""}
                onChange={(e) => dispatch({ type: "SET_FIELD", field: "rank", value: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                1 represents the highest rank (Head Administrator). Higher numbers indicate lower ranks.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={() => dispatch({ type: "CLOSE" })}
              disabled={updatePositionMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={handleUpdatePosition}
              disabled={
                modal.kind !== "editPosition" ||
                !modal.name ||
                !modal.rank ||
                updatePositionMutation.isPending
              }
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- ALERT DIALOGS FOR DELETION --- */}

      <AlertDialog
        open={modal.kind === "deleteUnit"}
        onOpenChange={(val) => !val && !deleteUnitMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Organization Unit?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this unit? All memberships tied to it will be disabled. This action cannot be fully undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteUnitMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmDeleteUnit();
              }}
              disabled={deleteUnitMutation.isPending}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={modal.kind === "deleteUnitType"}
        onOpenChange={(val) => !val && !deleteUnitTypeMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Unit Type?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this unit type? Units assigned to this type may lose their categorization.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteUnitTypeMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmDeleteUnitType();
              }}
              disabled={deleteUnitTypeMutation.isPending}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={modal.kind === "deletePosition"}
        onOpenChange={(val) => !val && !deletePositionMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Position Type?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this position type? All memberships with this position will be disabled.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePositionMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmDeletePosition();
              }}
              disabled={deletePositionMutation.isPending}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* --- Approve Dialog (Join Requests) --- */}
      <Dialog
        open={modal.kind === "approveJoinRequest"}
        onOpenChange={(open) => !open && !approveMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Join Request</DialogTitle>
            <DialogDescription>
              Assign the new member to a specific unit, position, and role within the organization.
            </DialogDescription>
          </DialogHeader>

          {approvingRequest && (
            <div className="rounded-lg border border-border bg-muted/40 p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Applicant
              </p>
              <p className="font-semibold text-foreground break-words">
                {approvingRequest.user_first_name} {approvingRequest.user_last_name}
              </p>
              <p className="text-sm text-muted-foreground break-all">
                {approvingRequest.user_email}
              </p>
            </div>
          )}

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label>Unit</Label>
              <Select
                classNames={{ input: "min-h-[44px]" }}
                value={modal.kind === "approveJoinRequest" ? modal.unitId : ""}
                onValueChange={(val) => dispatch({ type: "SET_FIELD", field: "unitId", value: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a unit" />
                </SelectTrigger>
                <SelectContent>
                  {realUnits?.map((unit) => (
                    <SelectItem key={unit.id} value={unit.id.toString()}>
                      {unit.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Position</Label>
              <Select
                classNames={{ input: "min-h-[44px]" }}
                value={modal.kind === "approveJoinRequest" ? modal.positionId : ""}
                onValueChange={(val) => dispatch({ type: "SET_FIELD", field: "positionId", value: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a position" />
                </SelectTrigger>
                <SelectContent>
                  {realPositions?.map((pos) => (
                    <SelectItem key={pos.id} value={pos.id.toString()}>
                      {pos.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>System Role</Label>
              <Select
                classNames={{ input: "min-h-[44px]" }}
                value={modal.kind === "approveJoinRequest" ? modal.role : "Member"}
                onValueChange={(val) => dispatch({ type: "SET_FIELD", field: "role", value: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Member">Member</SelectItem>
                  <SelectItem value="Admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={() => dispatch({ type: "CLOSE" })}
              disabled={approveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              className="min-h-[44px] sm:min-h-[38px]"
              onClick={handleApproveConfirm}
              disabled={
                modal.kind !== "approveJoinRequest" ||
                !modal.unitId ||
                !modal.positionId ||
                approveMutation.isPending
              }
            >
              Confirm Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Alert Dialog */}
      <AlertDialog
        open={modal.kind === "rejectJoinRequest"}
        onOpenChange={(val) => !val && !rejectMutation.isPending && dispatch({ type: "CLOSE" })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject Join Request?</AlertDialogTitle>
            <AlertDialogDescription>
              {rejectingRequest ? (
                <>
                  Are you sure you want to reject the request from{" "}
                  <strong>
                    {rejectingRequest.user_first_name} {rejectingRequest.user_last_name}
                  </strong>{" "}
                  (<span className="break-all">{rejectingRequest.user_email}</span>)? The user will not be added to the organization.
                </>
              ) : (
                "Are you sure you want to reject this request? The user will not be added to the organization."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rejectMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                handleRejectConfirm();
              }}
              disabled={rejectMutation.isPending}
            >
              Reject
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminOrganization;
