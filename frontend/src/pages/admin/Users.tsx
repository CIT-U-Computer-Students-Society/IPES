import { formatApiError } from "@/lib/api";
import { useState, useMemo } from "react";
import { Drawer } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import {
  Users,
  Search,
  MoreHorizontal,
  Shield,
  ShieldCheck,
  UserCheck,
  Settings2,
  UserPlus,
  UserMinus,
  AlertTriangle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { toast as sonnerToast } from "@/lib/notifications";
import { resolveOrgPrimaryMembership, useUsers, useCurrentUser, type User } from "@/hooks/useUsers";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import {
  useUpdateMembership,
  useOrganizationUnits,
  usePositionTypes,
  useCreateMembership,
  useRemoveMember,
  useSetMemberRole,
} from "@/hooks/useOrganizations";

const ROLE_FILTER_OPTIONS = [
  { value: "all", label: "All Roles" },
  { value: "admin", label: "Admin" },
  { value: "member", label: "Non-Admin" },
] as const;

const StatsSkeleton = () => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
    {[1, 2, 3, 4].map((i) => (
      <Card key={i}>
        <CardContent className="p-3 sm:p-4">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg shrink-0" />
            <div className="min-w-0">
              <Skeleton className="h-6 sm:h-8 w-10 sm:w-12 mb-1" />
              <Skeleton className="h-3.5 sm:h-4 w-16 sm:w-20" />
            </div>
          </div>
        </CardContent>
      </Card>
    ))}
  </div>
);

// Loading skeleton for desktop table
const TableSkeleton = () => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>User</TableHead>
        <TableHead>Role</TableHead>
        <TableHead>Status</TableHead>
        <TableHead>Org Unit / Position</TableHead>
        <TableHead className="text-right">Actions</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {[1, 2, 3, 4, 5].map((i) => (
        <TableRow key={i}>
          <TableCell>
            <div className="flex items-center gap-3">
              <Skeleton className="w-10 h-10 rounded-full" />
              <div>
                <Skeleton className="h-4 w-32 mb-1" />
                <Skeleton className="h-3 w-40" />
              </div>
            </div>
          </TableCell>
          <TableCell><Skeleton className="h-6 w-20" /></TableCell>
          <TableCell><Skeleton className="h-6 w-16" /></TableCell>
          <TableCell><Skeleton className="h-4 w-24" /></TableCell>
          <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);

// Loading skeleton for compact mobile/tablet directory
const CompactDirectorySkeleton = () => (
  <div className="divide-y divide-border">
    {[1, 2, 3, 4, 5].map((i) => (
      <div key={i} className="flex items-center gap-3 px-3.5 py-3">
        <Skeleton className="w-10 h-10 rounded-full shrink-0" />
        <div className="flex-1 min-w-0 space-y-1.5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-44" />
        </div>
        <Skeleton className="w-9 h-9 rounded-md shrink-0" />
      </div>
    ))}
  </div>
);

const AdminUsers = () => {
  const { activeOrganizationId } = useOrganizationState();
  const { data: currentUser } = useCurrentUser();
  const isCompactViewport = useMediaQuery("(max-width: 1023px)", false);

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [drawerUserId, setDrawerUserId] = useState<number | null>(null);

  type UsersModalState =
    | { kind: "idle" }
    | { kind: "manageRoles"; userId: number; unit_id?: number; position_id?: number }
    | { kind: "confirmRemove"; user: User };

  const [modal, setModal] = useState<UsersModalState>({ kind: "idle" });

  const toast = ({ title, description, variant }: { title: string; description?: string; variant?: string }) => {
    if (variant === "destructive") {
      sonnerToast.error(title, { description });
    } else {
      sonnerToast.success(title, { description });
    }
  };

  // Fetch users from API (Filtered by Organization ID)
  const { data: users, isLoading, error, refetch } = useUsers({ organization_id: activeOrganizationId ?? undefined });
  const { data: units, isError: unitsError } = useOrganizationUnits(activeOrganizationId ?? undefined);
  const { data: positions, isError: positionsError } = usePositionTypes(activeOrganizationId ?? undefined);

  const selectedUser = useMemo(
    () => (modal.kind === "manageRoles" ? users?.find((u: User) => u.id === modal.userId) || null : null),
    [users, modal]
  );

  const drawerUser = useMemo(
    () => (drawerUserId != null ? users?.find((u: User) => u.id === drawerUserId) || null : null),
    [users, drawerUserId]
  );

  // Mutations
  const updateMembership = useUpdateMembership();
  const createMembership = useCreateMembership();
  const removeMember = useRemoveMember();
  const setMemberRole = useSetMemberRole();

  // Filter users
  const filteredUsers = users?.filter((user: User) => {
    const fullName = `${user.first_name} ${user.last_name}`.toLowerCase();
    const matchesSearch =
      fullName.includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase());

    const activeMembership = resolveOrgPrimaryMembership(user.memberships, activeOrganizationId);
    const userRole = activeMembership ? activeMembership.role : "Member";

    const matchesRole =
      roleFilter === "all" ||
      (roleFilter === "admin" && userRole.toLowerCase() === "admin") ||
      (roleFilter === "member" && userRole.toLowerCase() !== "admin");
    return matchesSearch && matchesRole;
  }) || [];

  // Calculate stats — role is injected by the server from OrganizationRole
  const stats = {
    total: filteredUsers.length || 0,
    admins:
      filteredUsers.filter(
        (u: User) => resolveOrgPrimaryMembership(u.memberships, activeOrganizationId)?.role === "Admin"
      ).length || 0,
    nonAdmins:
      filteredUsers.filter(
        (u: User) => resolveOrgPrimaryMembership(u.memberships, activeOrganizationId)?.role !== "Admin"
      ).length || 0,
    active: filteredUsers.filter((u: User) => u.is_active).length || 0,
  };

  const getUserOrgSummary = (user: User) => {
    const activeMemberships =
      user.memberships?.filter((m) => m.organization_id === activeOrganizationId) || [];
    const isAdmin = activeMemberships.some((m) => m.role === "Admin");
    const isActive = activeMemberships.some((m) => m.is_active);
    const assignments = activeMemberships.filter((m) => m.id != null && m.is_active);
    return { isAdmin, isActive, assignments };
  };

  // Handle adding new role
  const handleAddRole = async () => {
    if (modal.kind !== "manageRoles" || !selectedUser || !modal.unit_id || !modal.position_id) return;

    try {
      await createMembership.mutateAsync({
        user_id: selectedUser.id,
        unit_id: modal.unit_id,
        position_id: modal.position_id,
      });
      toast({
        title: "Success",
        description: "Role added successfully",
      });
      setModal({ kind: "manageRoles", userId: selectedUser.id });
    } catch (error) {
      toast({
        title: "Error",
        description: formatApiError(error),
        variant: "destructive",
      });
    }
  };

  // Handle removing a specific role
  const handleRemoveRole = async (membershipId: number) => {
    try {
      await updateMembership.mutateAsync({
        id: membershipId,
        data: { is_active: false },
      });
      toast({
        title: "Success",
        description: "Role removed successfully",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: formatApiError(error),
        variant: "destructive",
      });
    }
  };

  // Handle granting or revoking privileges
  const handleToggleAdminStatus = async (user: User) => {
    const membership = resolveOrgPrimaryMembership(user.memberships, activeOrganizationId);
    if (!membership || setMemberRole.isPending) return;

    const isCurrentlyAdmin = membership.role === "Admin";

    // Prevent an admin from revoking their own adminship
    if (isCurrentlyAdmin && user.id === currentUser?.id) {
      toast({
        title: "Action Blocked",
        description: "You cannot revoke your own admin privileges.",
        variant: "destructive",
      });
      return;
    }

    try {
      await setMemberRole.mutateAsync({
        user_id: user.id,
        role: isCurrentlyAdmin ? "Member" : "Admin",
      });
      toast({
        title: "Success",
        description: `Admin privileges ${isCurrentlyAdmin ? "revoked" : "granted"} successfully`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: formatApiError(error),
        variant: "destructive",
      });
    }
  };

  // Handle removal from org — opens confirmation dialog
  const handleRemoveFromOrganization = (user: User) => {
    if (user.id === currentUser?.id) {
      toast({
        title: "Action Blocked",
        description: "You cannot remove yourself from the organization.",
        variant: "destructive",
      });
      return;
    }
    setDrawerUserId(null);
    setModal({ kind: "confirmRemove", user });
  };

  const confirmRemoveFromOrganization = async () => {
    if (modal.kind !== "confirmRemove") return;
    try {
      await removeMember.mutateAsync({
        user_id: modal.user.id,
      });
      setModal({ kind: "idle" });
      toast({
        title: "Success",
        description: "User removed from organization",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: formatApiError(error),
        variant: "destructive",
      });
    }
  };

  const renderUserActionsMenu = (user: User, isAdmin: boolean, compact = false) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${user.first_name} ${user.last_name}`}
          className={compact ? "min-h-[44px] min-w-[44px]" : undefined}
        >
          <MoreHorizontal className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          className={compact ? "min-h-[40px]" : undefined}
          onClick={() => {
            setDrawerUserId(null);
            setModal({ kind: "manageRoles", userId: user.id });
          }}
        >
          <Settings2 className="w-4 h-4 mr-2" />
          Manage Roles
        </DropdownMenuItem>
        <DropdownMenuItem
          className={compact ? "min-h-[40px]" : undefined}
          onClick={() => handleToggleAdminStatus(user)}
          disabled={(user.id === currentUser?.id && isAdmin) || setMemberRole.isPending}
        >
          {isAdmin ? (
            <>
              <UserMinus className="w-4 h-4 mr-2" />
              <span>Revoke Admin Privileges</span>
            </>
          ) : (
            <>
              <UserPlus className="w-4 h-4 mr-2" />
              Grant Admin Privileges
            </>
          )}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className={`text-destructive ${compact ? "min-h-[40px]" : ""}`}
          onClick={() => handleRemoveFromOrganization(user)}
          disabled={user.id === currentUser?.id}
        >
          <AlertTriangle className="w-4 h-4 mr-2" />
          Remove from Organization
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Organization Members</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage system users currently enrolled in your organization.
          </p>
        </div>
      </div>

      {/* Compact M3 Summary Strip / Stats */}
      {isLoading ? (
        <StatsSkeleton />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
          <Card>
            <CardContent className="p-3 sm:p-4">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">
                    {stats.total}
                  </p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Total Users</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3 sm:p-4">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-purple-100 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-purple-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">
                    {stats.admins}
                  </p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Admins</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3 sm:p-4">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">
                    {stats.nonAdmins}
                  </p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Non-Admins</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3 sm:p-4">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-green-100 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-green-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums leading-tight">
                    {stats.active}
                  </p>
                  <p className="text-xs sm:text-sm text-muted-foreground truncate">Active</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Error State */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="p-4">
            <div className="text-center py-4">
              <p className="text-destructive">Failed to load users</p>
              <Button variant="outline" onClick={() => refetch()} className="mt-2 min-h-[44px]">
                Retry
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Compact Directory (< 1024px: phone & portrait tablet) vs Desktop Table (>= 1024px) */}
      {isCompactViewport ? (
        <div className="space-y-3">
          {/* Full-width Search + M3 Segmented Role Filter Pills */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search users..."
                className="pl-10 pr-10 min-h-[44px]"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear user search"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-3 gap-1.5 rounded-xl bg-muted p-1"
              role="group"
              aria-label="Filter users by role"
            >
              {ROLE_FILTER_OPTIONS.map((option) => {
                const active = roleFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRoleFilter(option.value)}
                    className={`min-h-[40px] rounded-lg px-2 text-xs sm:text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Uniform 2-line M3 Contact Directory */}
          <Card className="overflow-hidden">
            <CardContent className="p-0">
              {isLoading ? (
                <CompactDirectorySkeleton />
              ) : filteredUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8 px-4">
                  No users found
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {filteredUsers.map((user) => {
                    const { isAdmin, isActive, assignments } = getUserOrgSummary(user);
                    const assignmentSummary =
                      assignments.length === 0
                        ? "Unassigned"
                        : assignments.length === 1
                          ? `${assignments[0].unit_name} · ${assignments[0].position_name}`
                          : `${assignments.length} assignments`;

                    return (
                      <div key={user.id} className="flex items-center gap-1 pr-1.5">
                        <button
                          type="button"
                          onClick={() => setDrawerUserId(user.id)}
                          className="flex flex-1 items-center gap-3 min-w-0 py-3 pl-3.5 pr-1.5 text-left hover:bg-muted/40 active:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <Avatar className="h-10 w-10 shrink-0">
                            <AvatarImage
                              src={user.display_picture || undefined}
                              alt={`${user.first_name} ${user.last_name}'s profile picture`}
                            />
                            <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                              {user.first_name[0]}
                              {user.last_name[0]}
                            </AvatarFallback>
                          </Avatar>

                          <div className="min-w-0 flex-1 space-y-1">
                            {/* Line 1: Name + Role badge */}
                            <div className="flex items-center gap-2 min-w-0">
                              <p className="font-medium text-sm text-foreground truncate">
                                {user.first_name} {user.last_name}
                              </p>
                              <Badge
                                variant={isAdmin ? "default" : "secondary"}
                                leftSection={isAdmin && <Shield className="w-3 h-3" />}
                                className="shrink-0"
                              >
                                {isAdmin ? "Admin" : "Member"}
                              </Badge>
                            </div>

                            {/* Line 2: Status badge + assignment count/summary */}
                            <div className="flex items-center gap-2 min-w-0 text-xs text-muted-foreground">
                              <Badge
                                variant={isActive ? "outline" : "secondary"}
                                className={`shrink-0 ${
                                  isActive ? "text-green-600 border-green-600" : ""
                                }`}
                              >
                                {isActive ? "Active" : "Inactive"}
                              </Badge>
                              <span className="truncate">{assignmentSummary}</span>
                            </div>
                          </div>
                        </button>

                        <div className="shrink-0">
                          {renderUserActionsMenu(user, isAdmin, true)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Desktop Users Table (>= 1024px & jsdom default) */
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <CardTitle>All Users</CardTitle>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <Input
                    placeholder="Search users..."
                    className="pl-10 w-full"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger className="w-full sm:w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Roles</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="member">Non-Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Org Unit / Position</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8">
                        <p className="text-muted-foreground">No users found</p>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUsers.map((user) => {
                      const { isAdmin, isActive, assignments } = getUserOrgSummary(user);

                      return (
                        <TableRow key={user.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar>
                                <AvatarImage
                                  src={user.display_picture || undefined}
                                  alt={`${user.first_name} ${user.last_name}'s profile picture`}
                                />
                                <AvatarFallback className="bg-primary/10 text-primary">
                                  {user.first_name[0]}
                                  {user.last_name[0]}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <p className="font-medium text-foreground">
                                  {user.first_name} {user.last_name}
                                </p>
                                <p className="text-sm text-muted-foreground">{user.email}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={isAdmin ? "default" : "secondary"}
                              leftSection={isAdmin && <Shield className="w-3 h-3" />}
                            >
                              {isAdmin ? "Admin" : "Member"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={isActive ? "outline" : "secondary"}
                              className={isActive ? "text-green-600 border-green-600" : ""}
                            >
                              {isActive ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {assignments.length === 0 ? (
                              "Unassigned"
                            ) : (
                              <div className="space-y-2">
                                {assignments.map((m) => (
                                  <div key={m.id} className="leading-tight">
                                    {m.unit_name}
                                    <br />
                                    <span className="text-xs opacity-80">{m.position_name}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {renderUserActionsMenu(user, isAdmin)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Compact Viewport Member Detail Drawer */}
      <Drawer
        opened={isCompactViewport && drawerUser !== null}
        onClose={() => setDrawerUserId(null)}
        position="bottom"
        size="auto"
        title="Member Details"
        classNames={{
          content: "rounded-t-2xl max-h-[85dvh] bg-card text-card-foreground",
          header: "bg-card border-b border-border px-4 py-3",
          title: "text-base font-semibold text-foreground",
          body: "p-4 pb-6 safe-bottom overflow-y-auto",
        }}
      >
        {drawerUser && (() => {
          const { isAdmin, isActive, assignments } = getUserOrgSummary(drawerUser);
          const isSelf = drawerUser.id === currentUser?.id;

          return (
            <div className="space-y-5">
              {/* Identity header */}
              <div className="flex items-start gap-3">
                <Avatar className="h-12 w-12 shrink-0">
                  <AvatarImage
                    src={drawerUser.display_picture || undefined}
                    alt={`${drawerUser.first_name} ${drawerUser.last_name}'s profile picture`}
                  />
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                    {drawerUser.first_name[0]}
                    {drawerUser.last_name[0]}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-base text-foreground break-words">
                    {drawerUser.first_name} {drawerUser.last_name}
                  </h3>
                  <p className="text-sm text-muted-foreground break-all">{drawerUser.email}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <Badge
                      variant={isAdmin ? "default" : "secondary"}
                      leftSection={isAdmin && <Shield className="w-3 h-3" />}
                    >
                      {isAdmin ? "Admin" : "Member"}
                    </Badge>
                    <Badge
                      variant={isActive ? "outline" : "secondary"}
                      className={isActive ? "text-green-600 border-green-600" : ""}
                    >
                      {isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Assignments */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Unit &amp; Position Assignments
                </p>
                {assignments.length === 0 ? (
                  <p className="text-sm text-muted-foreground italic">
                    No unit or position assigned.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {assignments.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg border border-border bg-muted/30 px-3 py-2.5"
                      >
                        <p className="text-sm font-medium text-foreground">{m.unit_name}</p>
                        <p className="text-xs text-muted-foreground">{m.position_name}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="space-y-2 pt-2 border-t border-border">
                <Button
                  className="w-full min-h-[44px]"
                  onClick={() => {
                    const targetId = drawerUser.id;
                    setDrawerUserId(null);
                    setModal({ kind: "manageRoles", userId: targetId });
                  }}
                >
                  <Settings2 className="w-4 h-4" />
                  Manage Roles
                </Button>
                <Button
                  variant="outline"
                  className="w-full min-h-[44px]"
                  onClick={() => handleToggleAdminStatus(drawerUser)}
                  disabled={(isSelf && isAdmin) || setMemberRole.isPending}
                >
                  {isAdmin ? (
                    <>
                      <UserMinus className="w-4 h-4" />
                      Revoke Admin Privileges
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      Grant Admin Privileges
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  className="w-full min-h-[44px] border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => handleRemoveFromOrganization(drawerUser)}
                  disabled={isSelf}
                >
                  <AlertTriangle className="w-4 h-4" />
                  Remove from Organization
                </Button>
              </div>
            </div>
          );
        })()}
      </Drawer>

      {/* Manage Roles Dialog */}
      <Dialog
        open={modal.kind === "manageRoles"}
        onOpenChange={(open) => {
          if (!open && !createMembership.isPending && !updateMembership.isPending) {
            setModal({ kind: "idle" });
          }
        }}
      >
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Manage Roles: {selectedUser?.first_name} {selectedUser?.last_name}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Current Roles Section */}
            <div className="space-y-3">
              <Label>Current Assignments</Label>
              {(() => {
                const activeRoles =
                  selectedUser?.memberships?.filter(
                    (m) => m.organization_id === activeOrganizationId && m.is_active && m.id != null
                  ) || [];

                if (activeRoles.length === 0) {
                  return (
                    <p className="text-sm text-muted-foreground italic">
                      No unit or position assigned.
                    </p>
                  );
                }

                return (
                  <div className="space-y-2">
                    {activeRoles.map((role) => (
                      <div
                        key={role.id}
                        className="flex items-center justify-between gap-2 p-3 border rounded-lg bg-card text-card-foreground"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-sm break-words">{role.unit_name}</p>
                          <p className="text-xs text-muted-foreground break-words">
                            {role.position_name}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleRemoveRole(role.id)}
                          disabled={updateMembership.isPending}
                          title="Remove role"
                          aria-label={`Remove ${role.position_name} in ${role.unit_name}`}
                        >
                          <UserMinus className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Add New Role Section */}
            <div className="space-y-3.5 pt-5 border-t border-border">
              <Label className="text-base">Grant New Role</Label>
              <div className="grid gap-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Organization Unit</Label>
                  <Select
                    classNames={{ input: "min-h-[44px]" }}
                    nothingFoundMessage={
                      unitsError
                        ? "Couldn’t load organization units. Try again later."
                        : !units
                          ? "Loading organization units…"
                          : "No units yet. Go to Organization and select Add Unit to create one."
                    }
                    value={modal.kind === "manageRoles" ? modal.unit_id?.toString() || "" : ""}
                    onValueChange={(value) =>
                      setModal((prev) =>
                        prev.kind === "manageRoles"
                          ? { ...prev, unit_id: value ? parseInt(value, 10) : undefined }
                          : prev
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select unit..." />
                    </SelectTrigger>
                    <SelectContent>
                      {units?.map((unit) => (
                        <SelectItem key={unit.id} value={unit.id.toString()}>
                          {unit.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Position</Label>
                  <Select
                    classNames={{ input: "min-h-[44px]" }}
                    nothingFoundMessage={
                      positionsError
                        ? "Couldn’t load positions. Try again later."
                        : !positions
                          ? "Loading positions…"
                          : "No positions yet. Go to Organization and select Add Position Type to create one."
                    }
                    value={modal.kind === "manageRoles" ? modal.position_id?.toString() || "" : ""}
                    onValueChange={(value) =>
                      setModal((prev) =>
                        prev.kind === "manageRoles"
                          ? { ...prev, position_id: value ? parseInt(value, 10) : undefined }
                          : prev
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select position..." />
                    </SelectTrigger>
                    <SelectContent>
                      {positions?.map((pos) => (
                        <SelectItem key={pos.id} value={pos.id.toString()}>
                          {pos.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button
                onClick={handleAddRole}
                disabled={
                  createMembership.isPending ||
                  modal.kind !== "manageRoles" ||
                  !modal.unit_id ||
                  !modal.position_id
                }
                className="w-full min-h-[44px] mt-1"
              >
                <UserPlus className="w-4 h-4 mr-2" />
                Add Role Assignment
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove from Organization Confirmation Dialog */}
      <AlertDialog
        open={modal.kind === "confirmRemove"}
        onOpenChange={(open) => !open && !removeMember.isPending && setModal({ kind: "idle" })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove from Organization?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove{" "}
              <strong>
                {modal.kind === "confirmRemove"
                  ? `${modal.user.first_name} ${modal.user.last_name}`
                  : ""}
              </strong>{" "}
              from the organization? All their active memberships will be deactivated. This action can only be undone by re-approving a new join request.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMember.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmRemoveFromOrganization();
              }}
              disabled={removeMember.isPending}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminUsers;
