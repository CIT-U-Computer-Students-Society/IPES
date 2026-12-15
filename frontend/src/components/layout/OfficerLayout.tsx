import { IpesSpinner } from "@/components/ui/IpesSpinner";
import { RouteLoading } from "@/components/RouteLoading";
import { Suspense, useState } from "react";
import { Link, useLocation, Outlet, Navigate } from "react-router-dom";
import { Drawer } from "@mantine/core";
import { resolveOrgPrimaryMembership, useCurrentUser, useLogout } from "@/hooks/useUsers";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import {
  LayoutDashboard,
  ClipboardList,
  Trophy,
  BarChart3,
  LogOut,
  BookOpen,
  ExternalLink,
  MoreVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { ProfileEditorDialog } from "@/components/ProfileEditorDialog";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";

const navigation = [
  { name: "Dashboard", shortName: "Home", href: "/member/dashboard", icon: LayoutDashboard },
  { name: "My Evaluations", shortName: "Evaluate", href: "/member/evaluations", icon: ClipboardList },
  { name: "My Results", shortName: "Results", href: "/member/results", icon: BarChart3 },
  { name: "Accomplishments", shortName: "Portfolio", href: "/member/accomplishments", icon: Trophy },
];

const OfficerLayout = () => {
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { data: user, isLoading, isError } = useCurrentUser();
  const { activeOrganizationId } = useOrganizationState();
  const { logout } = useLogout();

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

  // Find their primary membership in the currently active organization
  const activeMembership = resolveOrgPrimaryMembership(
    user.memberships,
    activeOrganizationId
  );

  // Deny access if they don't have membership permissions within THIS specific org
  if (!activeMembership || !["Member", "Admin"].includes(activeMembership.role)) {
    return <Navigate to="/select-organization" replace />;
  }

  const initials = `${user.first_name?.[0] || ""}${user.last_name?.[0] || ""}`.toUpperCase() || "U";
  const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.email;
  const roleSubtitle =
    [activeMembership.unit_name, activeMembership.position_name].filter(Boolean).join(" • ") ||
    activeMembership.role;

  const isRouteActive = (href: string) =>
    href === "/member/evaluations"
      ? location.pathname.startsWith(href)
      : location.pathname === href;

  return (
    <div className="min-h-[100dvh] bg-background flex">
      {/* Desktop Sidebar (Expanded >= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-card border-r border-border lg:sticky lg:top-0 lg:h-screen lg:z-40 shrink-0">
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-border">
            <Link to="/member/dashboard" className="flex items-center gap-2.5 min-w-0">
              <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-7 h-7 object-contain shrink-0" />
              <div className="flex flex-col justify-center min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[#293F55] font-bold text-xl tracking-tight">IPES</span>
                  <span className="text-[10px] bg-blue-500/10 text-blue-600 px-1.5 py-0.5 rounded font-medium shrink-0">
                    Member
                  </span>
                </div>
                <span
                  className="text-xs text-muted-foreground truncate max-w-[150px]"
                  title={activeMembership.organization_name}
                >
                  {activeMembership.organization_name}
                </span>
              </div>
            </Link>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Member navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto flex flex-col">
            {navigation.map((item) => {
              const isActive = isRouteActive(item.href);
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
                  <span>{item.name}</span>
                </Link>
              );
            })}

            <div className="flex-1" />

            {/* Bottom Actions */}
            <div className="pt-4 mt-4 border-t border-border space-y-1">
              <a
                href="https://cit-u-computer-students-society.github.io/IPES/officer/getting-started/"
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
                  <p className="text-xs text-muted-foreground truncate">{roleSubtitle}</p>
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
        aria-label="Member navigation rail"
        data-testid="officer-nav-rail"
        className="hidden sm:flex lg:hidden flex-col items-center w-20 bg-card border-r border-border sticky top-0 h-[100dvh] z-40 py-3 px-1.5 shrink-0"
      >
        <Link
          to="/member/dashboard"
          aria-label="IPES Member Home"
          className="flex flex-col items-center justify-center w-12 h-12 rounded-xl hover:bg-muted transition-colors mb-3"
        >
          <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-7 h-7 object-contain" />
        </Link>

        <div className="flex-1 flex flex-col items-center gap-2 w-full">
          {navigation.map((item) => {
            const isActive = isRouteActive(item.href);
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
                    "flex items-center justify-center w-14 h-8 rounded-full transition-colors",
                    isActive ? "bg-primary/15 text-primary" : "hover:bg-muted"
                  )}
                >
                  <item.icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] leading-tight text-center truncate max-w-[72px]">
                  {item.shortName}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-2 pt-3 border-t border-border w-full">
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More member actions"
            className="flex flex-col items-center justify-center gap-1 w-full py-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors min-h-[48px]"
          >
            <MoreVertical className="w-5 h-5" />
            <span className="text-[11px] leading-tight">More</span>
          </button>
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
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-card/95 backdrop-blur border-b border-border flex items-center justify-between gap-3 px-4 sm:px-6 lg:hidden">
          <Link to="/member/dashboard" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/ipes-logo-colored.svg"
              alt="IPES Logo"
              className="w-7 h-7 object-contain shrink-0 sm:hidden"
            />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[#293F55] font-bold text-base tracking-tight shrink-0">IPES</span>
                <span className="text-[10px] bg-blue-500/10 text-blue-600 px-1.5 py-0.5 rounded-full font-semibold shrink-0">
                  Member
                </span>
              </div>
              <span
                className="text-xs text-muted-foreground truncate"
                title={activeMembership.organization_name}
              >
                {activeMembership.organization_name}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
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
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Open account and workspace menu"
              className="sm:hidden flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Page content — bottom safe space for M3 Bottom Navigation Bar on phones */}
        <main className="flex-1 p-4 sm:p-6 pb-24 sm:pb-6 overflow-x-clip">
          <Suspense fallback={<RouteLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* Material Design 3 Bottom Navigation Bar (Compact < 640px) */}
      <div
        role="region"
        aria-label="Member bottom navigation"
        data-testid="officer-bottom-nav"
        className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-card/95 backdrop-blur border-t border-border safe-bottom"
      >
        <div className="grid grid-cols-4 h-16 px-1">
          {navigation.map((item) => {
            const isActive = isRouteActive(item.href);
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
                    "flex items-center justify-center w-14 h-7 rounded-full transition-colors",
                    isActive ? "bg-primary/15 text-primary" : ""
                  )}
                >
                  <item.icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] leading-tight truncate max-w-[76px]">
                  {item.shortName}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Mantine Bottom / Utility Sheet for Mobile & Tablet */}
      <Drawer
        opened={moreOpen}
        onClose={() => setMoreOpen(false)}
        position="bottom"
        size="auto"
        radius="lg"
        title={
          <div className="flex items-center gap-2.5">
            <Avatar className="!w-8 !h-8 shrink-0">
              <AvatarImage src={user.display_picture || undefined} alt={`${fullName}'s profile picture`} />
              <AvatarFallback className="text-xs">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{fullName}</p>
              <p className="text-xs text-muted-foreground truncate">{roleSubtitle}</p>
            </div>
          </div>
        }
        styles={{
          content: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
          body: { paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))" },
        }}
      >
        <div className="space-y-1.5 pt-1">
          <a
            href="https://cit-u-computer-students-society.github.io/IPES/officer/getting-started/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors min-h-[48px]"
          >
            <BookOpen className="w-5 h-5 text-muted-foreground" />
            <span className="flex-1">User Guide</span>
            <ExternalLink aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          </a>
          <Link
            to="/select-organization"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors min-h-[48px]"
          >
            <LogOut className="w-5 h-5 rotate-180 text-muted-foreground" />
            <span>Switch Organization</span>
          </Link>
          <div className="pt-2 mt-2 border-t border-border">
            <Button
              variant="ghost"
              className="w-full justify-start min-h-[48px] text-destructive hover:text-destructive hover:bg-destructive/10"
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

export default OfficerLayout;
