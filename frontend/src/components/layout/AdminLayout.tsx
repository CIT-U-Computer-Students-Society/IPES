import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { RouteLoading } from "@/components/RouteLoading";
import { Suspense, useState } from "react";
import { Link, useLocation, Outlet, Navigate } from "react-router-dom";
import { Drawer } from "@mantine/core";
import { resolveOrgPrimaryMembership, useCurrentUser, useLogout } from "@/hooks/useUsers";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import { useAnalyticsSummary } from "@/hooks/useOrganizations";
import {
  LayoutDashboard,
  Users,
  Building2,
  FileEdit,
  ClipboardList,
  BarChart3,
  Trophy,
  Settings,
  Shield,
  LogOut,
  BookOpen,
  ExternalLink,
  MoreHorizontal,
  ArrowLeftRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { ProfileEditorDialog } from "@/components/ProfileEditorDialog";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";

const navigation = [
  { name: "Dashboard", shortName: "Home", href: "/admin/dashboard", icon: LayoutDashboard },
  { name: "Organization", shortName: "Org", href: "/admin/organization", icon: Building2 },
  { name: "Users", shortName: "Users", href: "/admin/users", icon: Users },
  { name: "Accomplishments", shortName: "Reviews", href: "/admin/accomplishments", icon: Trophy },
  { name: "Form Builder", shortName: "Builder", href: "/admin/forms", icon: FileEdit },
  { name: "Assignments", shortName: "Matrix", href: "/admin/assignments", icon: ClipboardList },
  { name: "Analytics", shortName: "Analytics", href: "/admin/analytics", icon: BarChart3 },
  { name: "Audit Log", shortName: "Audit", href: "/admin/audit-log", icon: Shield },
  { name: "Settings", shortName: "Settings", href: "/admin/settings", icon: Settings },
];

const primaryAdminTabs = [
  navigation[0], // Dashboard -> Home
  navigation[1], // Organization -> Org
  navigation[3], // Accomplishments -> Reviews
  navigation[5], // Assignments -> Matrix
];

const secondaryAdminNav = [
  navigation[2], // Users
  navigation[4], // Form Builder
  navigation[6], // Analytics
  navigation[7], // Audit Log
  navigation[8], // Settings
];

const mySpaceNav = [
  { name: "Dashboard", shortName: "Home", href: "/admin/my-dashboard", icon: LayoutDashboard },
  { name: "My Evaluations", shortName: "Evaluate", href: "/admin/my-evaluations", icon: ClipboardList },
  { name: "My Results", shortName: "Results", href: "/admin/my-results", icon: BarChart3 },
  { name: "Accomplishments", shortName: "Portfolio", href: "/admin/my-accomplishments", icon: Trophy },
];

const AdminLayout = () => {
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { data: user, isLoading, isError } = useCurrentUser();
  const { activeOrganizationId } = useOrganizationState();
  const { logout } = useLogout();

  const activeMembership = resolveOrgPrimaryMembership(
    user?.memberships,
    activeOrganizationId
  );
  const isConfirmedAdmin = Boolean(
    !isLoading &&
      !isError &&
      user &&
      activeOrganizationId &&
      activeMembership?.role === "Admin"
  );

  const { data: analyticsSummary } = useAnalyticsSummary(undefined, {
    enabled: isConfirmedAdmin,
  });

  const pendingJoinCount = analyticsSummary?.pending_join_requests ?? 0;
  const pendingAccomplishmentCount = analyticsSummary?.pending_accomplishments ?? 0;

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background">
        <IpesSpinner className="w-8 h-8" />
      </div>
    );
  }

  // Validate User Context
  if (isError || !user || !activeOrganizationId) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Deny access if they don't have Admin permissions within THIS specific org
  if (!activeMembership || activeMembership.role !== "Admin") {
    return <Navigate to="/select-organization" replace />;
  }

  const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.email;
  const initials = `${user.first_name?.[0] || ""}${user.last_name?.[0] || ""}`.toUpperCase() || "U";

  // Check if they have a membership role that is NOT part of the system org unit
  const hasMemberRole = user.memberships?.some(
    (m) => m.organization_id === activeOrganizationId && m.unit_name !== "Administrators"
  );

  const isInMySpace = location.pathname.startsWith("/admin/my-");
  const isSecondaryRouteActive = secondaryAdminNav.some((item) => location.pathname === item.href);

  const getBadgeCount = (href: string) => {
    if (href === "/admin/organization") return pendingJoinCount;
    if (href === "/admin/accomplishments") return pendingAccomplishmentCount;
    return 0;
  };

  const formatBadge = (count: number) => (count > 99 ? "99+" : String(count));

  const activeBottomTabs = isInMySpace ? mySpaceNav : primaryAdminTabs;

  const isItemActive = (href: string) =>
    href === "/admin/my-evaluations"
      ? location.pathname.startsWith(href)
      : location.pathname === href;

  return (
    <div className="min-h-[100dvh] bg-background flex">
      {/* Desktop Sidebar (Expanded >= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-card border-r border-border lg:sticky lg:top-0 lg:h-screen lg:z-40 shrink-0">
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-border">
            <Link to="/admin/dashboard" className="flex items-center gap-2.5 min-w-0">
              <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-7 h-7 object-contain shrink-0" />
              <div className="flex flex-col justify-center min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[#293F55] font-bold text-xl tracking-tight">IPES</span>
                  <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium shrink-0">
                    Admin
                  </span>
                </div>
                <span
                  className="text-xs text-muted-foreground truncate max-w-[140px]"
                  title={activeMembership?.organization_name}
                >
                  {activeMembership?.organization_name}
                </span>
              </div>
            </Link>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Admin navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto flex flex-col">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href;
              const badgeCount = getBadgeCount(item.href);
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  <item.icon className="w-5 h-5 shrink-0" />
                  <span className="flex-1">{item.name}</span>
                  {badgeCount > 0 && (
                    <span className="flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-semibold bg-destructive text-destructive-foreground rounded-full">
                      {formatBadge(badgeCount)}
                    </span>
                  )}
                </Link>
              );
            })}

            {/* My Space Section */}
            {hasMemberRole && (
              <>
                <div className="px-3 pt-4 pb-2">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    My Space
                  </span>
                </div>
                {mySpaceNav.map((item) => {
                  const isActive = isItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      )}
                    >
                      <item.icon className="w-5 h-5 shrink-0" />
                      {item.name}
                    </Link>
                  );
                })}
              </>
            )}

            <div className="flex-1" />

            {/* Bottom Actions */}
            <div className="pt-4 mt-4 border-t border-border space-y-1">
              <a
                href="https://cit-u-computer-students-society.github.io/IPES/admin/organization-setup/"
                target="_blank"
                title="Open User Guide in a new tab"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <BookOpen className="w-5 h-5 shrink-0" />
                User Guide
                <ExternalLink aria-hidden="true" className="ml-auto h-4 w-4" />
              </a>
              <Link
                to="/select-organization"
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <LogOut className="w-5 h-5 rotate-180 shrink-0" />
                Switch Organization
              </Link>
            </div>
          </nav>

          {/* User section */}
          <div className="p-4 border-t border-border">
            <ProfileEditorDialog>
              <div className="flex items-center gap-3 mb-3 cursor-pointer hover:bg-muted/50 p-2 rounded-lg transition-colors">
                <Avatar className="!w-9 !h-9 shrink-0">
                  <AvatarImage src={user.display_picture || undefined} alt={`${fullName}'s profile picture`} />
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{fullName}</p>
                  <p className="text-xs text-muted-foreground truncate">System Administrator</p>
                </div>
              </div>
            </ProfileEditorDialog>
            <Link to="/login">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start text-muted-foreground mt-2"
                onClick={(e) => {
                  e.preventDefault();
                  logout();
                }}
              >
                <LogOut className="w-4 h-4 mr-2" />
                Sign out
              </Button>
            </Link>
          </div>
        </div>
      </aside>

      {/* Material Design 3 Navigation Rail (Medium 640px–1023px) */}
      <aside
        aria-label="Admin navigation rail"
        data-testid="admin-nav-rail"
        className="hidden sm:flex lg:hidden flex-col items-center w-20 bg-card border-r border-border sticky top-0 h-[100dvh] z-40 py-3 px-1.5 shrink-0"
      >
        <Link
          to="/admin/dashboard"
          aria-label="IPES Admin Home"
          className="flex items-center justify-center w-12 h-12 rounded-xl hover:bg-muted transition-colors mb-3"
        >
          <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-7 h-7 object-contain" />
        </Link>

        <div className="flex-1 flex flex-col items-center gap-2 w-full">
          {activeBottomTabs.map((item) => {
            const isActive = isItemActive(item.href);
            const badgeCount = getBadgeCount(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 w-full py-1.5 rounded-xl transition-colors min-h-[56px]",
                  isActive ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "relative flex items-center justify-center w-14 h-8 rounded-full transition-colors",
                    isActive ? "bg-primary/15 text-primary" : "hover:bg-muted"
                  )}
                >
                  <item.icon className="w-5 h-5" />
                  {badgeCount > 0 && (
                    <span className="absolute -top-1 right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold bg-destructive text-destructive-foreground rounded-full">
                      {formatBadge(badgeCount)}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-tight text-center truncate max-w-[72px]">
                  {item.shortName}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More admin destinations"
            aria-expanded={moreOpen}
            className={cn(
              "flex flex-col items-center justify-center gap-1 w-full py-1.5 rounded-xl transition-colors min-h-[56px]",
              isSecondaryRouteActive || moreOpen
                ? "text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center w-14 h-8 rounded-full transition-colors",
                isSecondaryRouteActive || moreOpen ? "bg-primary/15 text-primary" : "hover:bg-muted"
              )}
            >
              <MoreHorizontal className="w-5 h-5" />
            </span>
            <span className="text-[11px] leading-tight">More</span>
          </button>
        </div>

        <div className="flex flex-col items-center gap-2 pt-3 border-t border-border w-full">
          {hasMemberRole && (
            <Link
              to={isInMySpace ? "/admin/dashboard" : "/admin/my-dashboard"}
              title={isInMySpace ? "Return to Admin workspace" : "Switch to My Space"}
              aria-label={isInMySpace ? "Return to Admin workspace" : "Switch to My Space"}
              className="flex flex-col items-center justify-center gap-0.5 w-full py-1.5 rounded-xl text-primary hover:bg-primary/10 transition-colors min-h-[44px]"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span className="text-[10px] font-semibold leading-tight">
                {isInMySpace ? "Admin" : "My Space"}
              </span>
            </Link>
          )}
          <ProfileEditorDialog>
            <button
              type="button"
              aria-label="Edit profile"
              className="flex items-center justify-center w-11 h-11 rounded-full hover:ring-2 hover:ring-primary/30 transition-all"
            >
              <Avatar className="!w-9 !h-9 shrink-0">
                <AvatarImage src={user.display_picture || undefined} alt={`${fullName}'s profile picture`} />
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
            </button>
          </ProfileEditorDialog>
        </div>
      </aside>

      {/* Main content column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact & Medium Top App Bar (< 1024px) */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-card/95 backdrop-blur border-b border-border flex items-center justify-between gap-2 px-4 sm:px-6 lg:hidden">
          <Link to={isInMySpace ? "/admin/my-dashboard" : "/admin/dashboard"} className="flex items-center gap-2.5 min-w-0">
            <img
              src="/ipes-logo-colored.svg"
              alt="IPES Logo"
              className="w-7 h-7 object-contain shrink-0 sm:hidden"
            />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[#293F55] font-bold text-base tracking-tight shrink-0">IPES</span>
                <span
                  className={cn(
                    "text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0",
                    isInMySpace ? "bg-blue-500/10 text-blue-600" : "bg-primary/10 text-primary"
                  )}
                >
                  {isInMySpace ? "My Space" : "Admin"}
                </span>
              </div>
              <span
                className="text-xs text-muted-foreground truncate"
                title={activeMembership?.organization_name}
              >
                {activeMembership?.organization_name}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasMemberRole && (
              <Link
                to={isInMySpace ? "/admin/dashboard" : "/admin/my-dashboard"}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-full text-xs font-semibold bg-muted text-foreground hover:bg-primary/10 hover:text-primary transition-colors border border-border/70"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{isInMySpace ? "Admin" : "My Space"}</span>
              </Link>
            )}
            <ProfileEditorDialog>
              <button
                type="button"
                aria-label="Edit profile"
                className="sm:hidden flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full hover:bg-muted transition-colors"
              >
                <Avatar className="!w-8 !h-8 shrink-0">
                  <AvatarImage src={user.display_picture || undefined} alt={`${fullName}'s profile picture`} />
                  <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                </Avatar>
              </button>
            </ProfileEditorDialog>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 pb-24 sm:pb-6 overflow-x-clip">
          <Suspense fallback={<RouteLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* Material Design 3 Bottom Navigation Bar (Compact < 640px) */}
      <div
        role="region"
        aria-label="Admin bottom navigation"
        data-testid="admin-bottom-nav"
        className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-card/95 backdrop-blur border-t border-border safe-bottom"
      >
        <div className="grid grid-cols-5 h-16 px-0.5">
          {activeBottomTabs.map((item) => {
            const isActive = isItemActive(item.href);
            const badgeCount = getBadgeCount(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-lg transition-colors",
                  isActive ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "relative flex items-center justify-center w-12 h-7 rounded-full transition-colors",
                    isActive ? "bg-primary/15 text-primary" : ""
                  )}
                >
                  <item.icon className="w-5 h-5" />
                  {badgeCount > 0 && (
                    <span className="absolute -top-1 right-0 flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[9px] font-bold bg-destructive text-destructive-foreground rounded-full">
                      {formatBadge(badgeCount)}
                    </span>
                  )}
                </span>
                <span className="text-[10px] leading-tight truncate max-w-[64px]">
                  {item.shortName}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More admin destinations"
            aria-expanded={moreOpen}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-lg transition-colors",
              isSecondaryRouteActive || moreOpen
                ? "text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center w-12 h-7 rounded-full transition-colors",
                isSecondaryRouteActive || moreOpen ? "bg-primary/15 text-primary" : ""
              )}
            >
              <MoreHorizontal className="w-5 h-5" />
            </span>
            <span className="text-[10px] leading-tight">More</span>
          </button>
        </div>
      </div>

      {/* Mantine Bottom Sheet for Secondary Destinations, My Space & Account Utilities */}
      <Drawer
        opened={moreOpen}
        onClose={() => setMoreOpen(false)}
        position="bottom"
        size="auto"
        radius="lg"
        title={
          <div className="flex items-center gap-2.5">
            <img src="/ipes-logo-colored.svg" alt="" className="w-6 h-6 object-contain" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">
                {activeMembership?.organization_name}
              </p>
              <p className="text-xs text-muted-foreground truncate">{fullName} • Administrator</p>
            </div>
          </div>
        }
        styles={{
          content: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, maxHeight: "85dvh" },
          body: { paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))" },
        }}
      >
        <div className="space-y-4 pt-1">
          <div>
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Admin Tools
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {secondaryAdminNav.map((item) => {
                const isActive = location.pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-medium border transition-colors min-h-[48px]",
                      isActive
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-foreground border-border/70 hover:bg-muted"
                    )}
                  >
                    <item.icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {hasMemberRole && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                My Space (Member View)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {mySpaceNav.map((item) => {
                  const isActive = isItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-medium border transition-colors min-h-[48px]",
                        isActive
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card text-foreground border-border/70 hover:bg-muted"
                      )}
                    >
                      <item.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-border space-y-1">
            <a
              href="https://cit-u-computer-students-society.github.io/IPES/admin/organization-setup/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors min-h-[44px]"
            >
              <BookOpen className="w-4 h-4 text-muted-foreground" />
              <span className="flex-1">User Guide</span>
              <ExternalLink aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
            </a>
            <Link
              to="/select-organization"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors min-h-[44px]"
            >
              <LogOut className="w-4 h-4 rotate-180 text-muted-foreground" />
              <span>Switch Organization</span>
            </Link>
            <Button
              variant="ghost"
              className="w-full justify-start min-h-[44px] text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => {
                setMoreOpen(false);
                logout();
              }}
            >
              <LogOut className="w-4 h-4 mr-3" />
              Sign out
            </Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
};

export default AdminLayout;
