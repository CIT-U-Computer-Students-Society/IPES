import { formatApiError } from "@/lib/api";
import React from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useCurrentUser, Membership, useLogout } from "@/hooks/useUsers";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import { useCreateOrganization, useJoinOrganization } from "@/hooks/useOrganizations";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BuildingIcon, ChevronRight, ShieldIcon, UserIcon, PlusIcon, LogOut } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/lib/notifications";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ProfileEditorDialog } from "@/components/ProfileEditorDialog";

const SelectOrganization = () => {
  const navigate = useNavigate();

  const { data: user, isLoading, isError } = useCurrentUser();
  const { setActiveOrganizationId, clearOrganizationState } = useOrganizationState();
  const { logout } = useLogout();

  React.useEffect(() => {
    // Clear active organization state when in the selector page
    clearOrganizationState();
  }, [clearOrganizationState]);

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [isJoinOpen, setIsJoinOpen] = React.useState(false);

  const [createForm, setCreateForm] = React.useState({
    name: "",
    code: "",
    description: "",
    period_year_start: new Date().toISOString().split("T")[0],
  });
  const [joinCode, setJoinCode] = React.useState("");

  const createOrgMutation = useCreateOrganization();
  const joinOrgMutation = useJoinOrganization();

  const memberships = React.useMemo(() => user?.memberships || [], [user?.memberships]);

  // Group memberships by organization
  const groupedOrgs = React.useMemo(() => {
    const groups = new Map<
      number,
      {
        orgId: number;
        orgName: string;
        isAdmin: boolean;
        positions: number;
        primaryMembership: Membership;
      }
    >();

    memberships.forEach((m) => {
      if (!groups.has(m.organization_id)) {
        groups.set(m.organization_id, {
          orgId: m.organization_id,
          orgName: m.organization_name,
          isAdmin: m.role === "Admin",
          positions: 1,
          primaryMembership: m,
        });
      } else {
        const group = groups.get(m.organization_id)!;
        group.positions += 1;
        if (m.role === "Admin") {
          group.isAdmin = true;
          group.primaryMembership = m; // Prioritize admin routing
        }
      }
    });

    return Array.from(groups.values());
  }, [memberships]);

  const handleSelectOrganization = (membership: Membership) => {
    setActiveOrganizationId(membership.organization_id);

    if (membership.role === "Admin") {
      navigate("/admin/dashboard");
    } else {
      navigate("/member/dashboard");
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createOrgMutation.mutate(createForm, {
      onSuccess: () => {
        setIsCreateOpen(false);
        setCreateForm({
          name: "",
          code: "",
          description: "",
          period_year_start: new Date().toISOString().split("T")[0],
        });
        toast.success("Organization Created", {
          description: `${createForm.name} was set up successfully.`,
        });
      },
      onError: (err) => {
        const errorMessage = formatApiError(err);
        toast.error("Failed to create organization", {
          description: errorMessage,
        });
      },
    });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    joinOrgMutation.mutate(
      { code: joinCode.trim() },
      {
        onSuccess: () => {
          setIsJoinOpen(false);
          setJoinCode("");
          toast.success("Join Request Sent", {
            description: "Waiting for Admin approval.",
          });
        },
        onError: (err) => {
          const errorMessage = formatApiError(err);
          toast.error("Failed to submit join request", {
            description: errorMessage,
          });
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-3xl space-y-5 animate-pulse">
          <Skeleton className="h-10 w-56" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!user || isError) return <Navigate to="/login" replace />;

  const onboardingActions = (
    <div className="flex flex-col sm:flex-row gap-3 w-full">
      <Dialog open={isJoinOpen} onOpenChange={setIsJoinOpen}>
        <DialogTrigger asChild>
          <Button className="gap-2 w-full sm:flex-1 min-h-[48px]">
            <BuildingIcon className="w-4 h-4 shrink-0" />
            <span>Join Organization</span>
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Join Organization</DialogTitle>
            <DialogDescription>
              Enter the unique organization code to send a join request.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleJoinSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="join_code">Organization Code</Label>
              <Input
                id="join_code"
                required
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Enter the code..."
                className="h-12 text-base"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                className="min-h-[44px]"
                onClick={() => setIsJoinOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="min-h-[44px]" disabled={joinOrgMutation.isPending}>
                {joinOrgMutation.isPending ? "Sending..." : "Submit Request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" className="gap-2 w-full sm:flex-1 min-h-[48px]">
            <PlusIcon className="w-4 h-4 shrink-0" />
            <span>Create New Organization</span>
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Organization</DialogTitle>
            <DialogDescription>
              Set up a new organization. You will automatically be assigned as its Admin.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Organization Name</Label>
              <Input
                id="name"
                required
                value={createForm.name}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Supreme Student Government"
                className="h-11 text-base"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="code">Code / Acronym</Label>
              <Input
                id="code"
                required
                value={createForm.code}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, code: e.target.value }))}
                placeholder="e.g. SSG"
                className="h-11 text-base"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                required
                value={createForm.description}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="Brief description of your organization"
                className="text-base"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="period_start">Initial Academic Year / Period Start</Label>
              <Input
                id="period_start"
                type="date"
                required
                value={createForm.period_year_start}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, period_year_start: e.target.value }))
                }
                className="h-11 text-base"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                className="min-h-[44px]"
                onClick={() => setIsCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="min-h-[44px]" disabled={createOrgMutation.isPending}>
                {createOrgMutation.isPending ? "Creating..." : "Create Organization"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col">
      {/* Compact M3 Top Account Bar */}
      <header className="sticky top-0 z-20 bg-card/95 backdrop-blur border-b border-border px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-7 h-7 object-contain shrink-0" />
          <span className="text-[#293F55] font-bold text-lg tracking-tight">IPES</span>
        </div>
        <div className="flex items-center gap-2">
          <ProfileEditorDialog>
            <Button variant="outline" size="sm" className="gap-1.5 min-h-[40px]">
              <UserIcon className="w-4 h-4" />
              <span>Edit Profile</span>
            </Button>
          </ProfileEditorDialog>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 min-h-[40px] text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            onClick={logout}
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-start sm:justify-center px-4 py-6 sm:p-6">
        <div className="w-full max-w-3xl space-y-6">
          {/* Direct-Entry Header */}
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Select Organization
            </h1>
            <p className="text-muted-foreground text-sm sm:text-base">
              Welcome back, {user?.first_name}. Choose a workspace to enter.
            </p>
          </div>

          {/* Memberships FIRST (Direct Entry) */}
          {memberships.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-10 px-5 text-center space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <BuildingIcon className="h-6 w-6 text-primary" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h2 className="text-lg font-semibold">No Organizations Yet</h2>
                  <p className="text-sm text-muted-foreground">
                    Join an existing student organization with an invite code or set up a new workspace below.
                  </p>
                </div>
                <div className="w-full max-w-md pt-1">{onboardingActions}</div>
                <Button onClick={() => logout()} variant="ghost" size="sm" className="min-h-[40px]">
                  Return to Login
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {groupedOrgs.map((group) => (
                  <Card
                    key={group.orgId}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectOrganization(group.primaryMembership)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectOrganization(group.primaryMembership);
                      }
                    }}
                    className="hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all cursor-pointer group hover:shadow-md"
                  >
                    <CardHeader className="p-4 sm:p-5 pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <CardTitle className="text-lg sm:text-xl group-hover:text-primary transition-colors break-words">
                            {group.orgName}
                          </CardTitle>
                          <CardDescription className="truncate">
                            {group.positions === 1
                              ? group.primaryMembership.unit_name
                              : `${group.positions} active positions`}
                          </CardDescription>
                        </div>
                        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                          <BuildingIcon className="h-5 w-5 text-primary" />
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="px-4 sm:px-5 pb-4 pt-0">
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          {group.isAdmin ? (
                            <ShieldIcon className="h-4 w-4 text-emerald-600 shrink-0" />
                          ) : (
                            <UserIcon className="h-4 w-4 text-blue-600 shrink-0" />
                          )}
                          <span className="font-semibold shrink-0">
                            {group.isAdmin ? "Admin" : "Member"}
                          </span>
                          {(group.positions > 1 || group.primaryMembership.position_name) && (
                            <span className="text-muted-foreground truncate">
                              •{" "}
                              {group.positions === 1
                                ? group.primaryMembership.position_name
                                : "Multiple Roles"}
                            </span>
                          )}
                        </div>
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-full text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Onboarding Actions BELOW Existing Memberships */}
              <div className="pt-4 border-t border-border space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Add another workspace
                </p>
                {onboardingActions}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default SelectOrganization;
