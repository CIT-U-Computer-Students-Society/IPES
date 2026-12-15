import { useEffect, useRef, useState } from "react";
import { Accordion } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import {
  Save,
  Bell,
  Shield,
  Database,
  Mail,
  Copy,
  Check,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert } from "@/components/ui/alert";
import {
  useDeleteOrganization,
  useUpdateOrganization,
  useOrganization,
} from "@/hooks/useOrganizations";
import { useCurrentMembership } from "@/hooks/useUsers";
import { useNavigate } from "react-router-dom";
import { useOrganizationState } from "@/contexts/OrganizationContext";
import { formatApiError } from "@/lib/api";
import { toast as sonnerToast } from "@/lib/notifications";

const AdminSettings = () => {
  const isMobileViewport = useMediaQuery("(max-width: 639px)", false);
  const [settings, setSettings] = useState({
    autoReminders: true,
    reminderDaysBefore: "3",
  });
  const navigate = useNavigate();
  const { activeOrganizationId } = useOrganizationState();
  const { data: currentMembership } = useCurrentMembership();
  const { mutate: deleteOrganization, isPending: isDeleting } = useDeleteOrganization();
  const { mutate: updateOrganization, isPending: isUpdatingOrg } = useUpdateOrganization();
  const { data: organization } = useOrganization();
  const toast = ({ title, description, variant }: { title: string; description?: string; variant?: string }) => {
    if (variant === "destructive") {
      sonnerToast.error(title, { description });
    } else {
      sonnerToast.success(title, { description });
    }
  };
  const [codeCopied, setCodeCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
  }, []);

  // Dialog states for deleting organization
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteOrgCode, setDeleteOrgCode] = useState("");
  const [deleteAdminPassword, setDeleteAdminPassword] = useState("");

  const [isOrgDirty, setIsOrgDirty] = useState(false);
  const [orgData, setOrgData] = useState({
    name: organization ? (organization.name ?? "") : (currentMembership?.organization_name || ""),
    description: organization?.description || "",
    email: organization ? (organization.email ?? "") : (currentMembership?.organization_email || ""),
  });

  const [orgSource, setOrgSource] = useState({ currentMembership, organization });
  if (orgSource.currentMembership !== currentMembership || orgSource.organization !== organization) {
    setOrgSource({ currentMembership, organization });
    if (!isOrgDirty && (currentMembership || organization)) {
      setOrgData({
        name: organization ? (organization.name ?? "") : (currentMembership?.organization_name || ""),
        description: organization?.description || "",
        email: organization ? (organization.email ?? "") : (currentMembership?.organization_email || ""),
      });
    }
  }

  const updateOrgField = (field: 'name' | 'description' | 'email', value: string) => {
    setIsOrgDirty(true);
    setOrgData((prev) => ({ ...prev, [field]: value }));
  };

  const handleDeleteDialogChange = (open: boolean) => {
    if (!open && isDeleting) return;
    setDeleteDialogOpen(open);
    if (!open) {
      setDeleteOrgCode("");
      setDeleteAdminPassword("");
    }
  };

  const handleSaveOrganization = () => {
    if (!activeOrganizationId) return;

    updateOrganization({
      id: activeOrganizationId,
      data: {
        name: orgData.name,
        description: orgData.description,
        email: orgData.email,
      }
    }, {
      onSuccess: () => {
        setIsOrgDirty(false);
        toast({
          title: "Success",
          description: "Organization details updated successfully."
        });
      },
      onError: (error) => {
        toast({
          variant: "destructive",
          title: "Error",
          description: formatApiError(error)
        });
      }
    });
  };

  const isAdmin = currentMembership?.role === 'Admin';

  const handleDeleteOrganization = () => {
    if (!activeOrganizationId) return;

    deleteOrganization(
      {
        id: activeOrganizationId,
        data: { code: deleteOrgCode, password: deleteAdminPassword }
      },
      {
        onSuccess: (response) => {
          toast({
            title: "Success",
            description: response.message || "Organization successfully deleted.",
          });
          setDeleteDialogOpen(false);
          setDeleteOrgCode("");
          setDeleteAdminPassword("");
          navigate("/select-organization");
        },
        onError: (error) => {
          toast({
            variant: "destructive",
            title: "Error",
            description: formatApiError(error) || "Please check your code and password and try again.",
          });
        }
      }
    );
  };

  const profilePreview = [
    orgData.name.trim() || "Untitled organization",
    orgData.email.trim() || "No sender email set",
  ].join(" · ");

  const reminderPreview = settings.autoReminders
    ? `Auto reminders: On (${settings.reminderDaysBefore}d before)`
    : "Auto reminders: Off";

  return (
    <div className="space-y-5 sm:space-y-6 min-w-0 pb-4 sm:pb-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">System Settings</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Configure organization details, sender email, and governance preferences
          </p>
        </div>
        {!isMobileViewport && (
          <div className="flex items-center gap-3 shrink-0">
            {isOrgDirty && (
              <span className="text-xs font-medium text-amber-700 dark:text-[#FCBD78]">
                Unsaved changes
              </span>
            )}
            <Button
              className="gradient-hero text-primary-foreground min-h-[40px]"
              onClick={handleSaveOrganization}
              disabled={isUpdatingOrg}
            >
              <Save className="w-4 h-4" />
              {isUpdatingOrg ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        )}
      </div>

      {/* Option C: Section Accordion */}
      <Accordion
        defaultValue="profile"
        variant="separated"
        radius="lg"
        chevronPosition="right"
        classNames={{
          item: "bg-card border border-border rounded-xl overflow-hidden shadow-sm transition-colors",
          control: "px-4 py-3.5 sm:px-5 sm:py-4 hover:bg-muted/40 min-h-[60px]",
          label: "p-0 min-w-0",
          content: "px-4 pb-5 pt-1 sm:px-5 sm:pb-6",
          chevron: "text-muted-foreground shrink-0 ml-2",
        }}
      >
        {/* 1. Organization Profile & Sender Email (Expanded by default) */}
        <Accordion.Item value="profile">
          <Accordion.Control>
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm sm:text-base text-foreground">
                    Organization Profile &amp; Sender Email
                  </span>
                  {isOrgDirty && (
                    <Badge variant="secondary" className="text-[11px]">
                      Modified
                    </Badge>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">
                  {profilePreview}
                </p>
              </div>
            </div>
          </Accordion.Control>
          <Accordion.Panel>
            <div className="space-y-5 pt-2 border-t border-border/60">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 min-w-0">
                  <Label htmlFor="org-name">Organization Name</Label>
                  <Input
                    id="org-name"
                    className="min-h-[44px] sm:min-h-[40px]"
                    value={orgData.name}
                    onChange={(e) => updateOrgField('name', e.target.value)}
                    placeholder="e.g. University Student Council"
                  />
                </div>
                <div className="space-y-2 min-w-0">
                  <Label htmlFor="org-email" className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-primary shrink-0" />
                    Organization Email Address
                  </Label>
                  <Input
                    id="org-email"
                    type="email"
                    className="min-h-[44px] sm:min-h-[40px]"
                    value={orgData.email}
                    onChange={(e) => updateOrgField('email', e.target.value)}
                    placeholder="noreply@ipes.university.edu"
                  />
                  <p className="text-xs text-muted-foreground">
                    Used as the sender for automated emails and notifications.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="org-description">Description</Label>
                <Textarea
                  id="org-description"
                  value={orgData.description}
                  onChange={(e) => updateOrgField('description', e.target.value)}
                  placeholder="Brief description of your organization"
                  rows={3}
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <Label htmlFor="org-code">Organization Code</Label>
                <p className="text-xs text-muted-foreground">
                  Share this code with members so they can join your organization.
                </p>
                <div className="flex items-center gap-2 max-w-md">
                  <Input
                    id="org-code"
                    value={organization?.code || ''}
                    readOnly
                    className="font-mono bg-muted min-h-[44px] sm:min-h-[40px] flex-1 min-w-0"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Copy organization code"
                    className="min-h-[44px] min-w-[44px] h-11 w-11 sm:h-10 sm:w-10 shrink-0"
                    onClick={() => {
                      if (organization?.code) {
                        navigator.clipboard.writeText(organization.code);
                        setCodeCopied(true);
                        if (copyTimerRef.current !== null) {
                          window.clearTimeout(copyTimerRef.current);
                        }
                        copyTimerRef.current = window.setTimeout(() => setCodeCopied(false), 2000);
                        toast({
                          title: "Copied!",
                          description: "Organization code copied to clipboard.",
                        });
                      }
                    }}
                  >
                    {codeCopied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>
          </Accordion.Panel>
        </Accordion.Item>

        {/* 2. Notification Reminders (Collapsed by default, clearly badged Preview) */}
        <Accordion.Item value="notifications">
          <Accordion.Control>
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm sm:text-base text-foreground">
                    Notification Reminders
                  </span>
                  <Badge variant="secondary" className="text-[11px]">
                    Preview · Coming soon
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">
                  {reminderPreview}
                </p>
              </div>
            </div>
          </Accordion.Control>
          <Accordion.Panel>
            <div className="space-y-5 pt-2 border-t border-border/60">
              <Alert className="bg-muted/50 border-border text-muted-foreground">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                  <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>
                    Automated deadline reminder scheduling is an upcoming feature. Controls below are a preview and are not yet saved to the server.
                  </span>
                </div>
              </Alert>

              <div className="flex items-center justify-between gap-4 min-h-[44px]">
                <div className="space-y-0.5 min-w-0">
                  <Label>Automatic Reminders</Label>
                  <p className="text-xs sm:text-sm text-muted-foreground">
                    Send email reminders for pending evaluations
                  </p>
                </div>
                <Switch
                  checked={settings.autoReminders}
                  onCheckedChange={(checked) => setSettings({ ...settings, autoReminders: checked })}
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <Label>Reminder Days Before Deadline</Label>
                <Select
                  value={settings.reminderDaysBefore}
                  onValueChange={(value) => setSettings({ ...settings, reminderDaysBefore: value })}
                >
                  <SelectTrigger className="w-full sm:w-48 min-h-[44px] sm:min-h-[40px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 day</SelectItem>
                    <SelectItem value="2">2 days</SelectItem>
                    <SelectItem value="3">3 days</SelectItem>
                    <SelectItem value="5">5 days</SelectItem>
                    <SelectItem value="7">7 days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Accordion.Panel>
        </Accordion.Item>

        {/* 3. Danger Zone (Collapsed by default, subtle destructive accent) */}
        <Accordion.Item
          value="danger"
          className="border-destructive/40 bg-destructive/[0.03]"
        >
          <Accordion.Control>
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <div className="w-10 h-10 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <span className="font-semibold text-sm sm:text-base text-destructive block">
                  Danger Zone
                </span>
                <p className="text-xs sm:text-sm text-destructive/80 truncate mt-0.5">
                  Permanently close and delete this organization
                </p>
              </div>
            </div>
          </Accordion.Control>
          <Accordion.Panel>
            <div className="pt-2 border-t border-destructive/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border border-destructive/25 rounded-lg bg-background">
                <div className="space-y-1 min-w-0">
                  <h4 className="font-medium text-destructive">Delete Organization</h4>
                  <p className="text-sm text-muted-foreground">
                    Permanently close this organization and deactivate all associated accounts, units, and structural models. <strong>This action cannot be undone.</strong>
                  </p>
                  {!isAdmin && (
                    <p className="text-xs font-semibold text-destructive mt-2">
                      You must be an Administrator to perform this action.
                    </p>
                  )}
                </div>

                <AlertDialog open={deleteDialogOpen} onOpenChange={handleDeleteDialogChange}>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="destructive"
                      className="w-full sm:w-auto min-h-[44px] shrink-0"
                      disabled={!isAdmin}
                    >
                      Delete Organization
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-destructive">Are you absolutely sure?</AlertDialogTitle>
                      <AlertDialogDescription className="space-y-4">
                        <p>
                          This action cannot be undone. This will permanently soft-delete the organization, deactivate all active unit architectures, and instantly log out all current members.
                        </p>
                        <Alert className="bg-destructive/10 text-destructive border-destructive/30 border">
                          Please enter the <strong>Organization Code</strong> and your <strong>Admin Password</strong> to confirm destruction.
                        </Alert>
                        <div className="space-y-4 mt-4">
                          <div className="space-y-2">
                            <Label className="text-foreground">Organization Code</Label>
                            <Input
                              placeholder="e.g. 5x8TqP"
                              className="min-h-[44px] sm:min-h-[40px]"
                              value={deleteOrgCode}
                              onChange={(e) => setDeleteOrgCode(e.target.value)}
                              autoComplete="off"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className="text-foreground">Your Password</Label>
                            <Input
                              type="password"
                              placeholder="Enter your password"
                              className="min-h-[44px] sm:min-h-[40px]"
                              value={deleteAdminPassword}
                              onChange={(e) => setDeleteAdminPassword(e.target.value)}
                            />
                          </div>
                        </div>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel
                        disabled={isDeleting}
                        className="min-h-[44px] sm:min-h-[40px]"
                        onClick={() => {
                          setDeleteOrgCode("");
                          setDeleteAdminPassword("");
                        }}
                      >
                        Cancel
                      </AlertDialogCancel>
                      <Button
                        variant="destructive"
                        className="min-h-[44px] sm:min-h-[40px]"
                        onClick={handleDeleteOrganization}
                        disabled={!deleteOrgCode || !deleteAdminPassword || isDeleting}
                      >
                        {isDeleting ? "Deleting..." : "Permanently Delete"}
                      </Button>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>

      {/* Mobile Sticky Bottom Save Bar (< 640px) — keeps strictly ONE Save Changes button in DOM */}
      {isMobileViewport && (
        <div className="sticky bottom-3 z-20 rounded-xl border border-border bg-card/95 backdrop-blur-md p-3 shadow-lg flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-foreground truncate">
              {isOrgDirty ? "Unsaved changes" : "Organization settings"}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              Profile &amp; sender email
            </p>
          </div>
          <Button
            className="gradient-hero text-primary-foreground min-h-[44px] px-4 shrink-0"
            onClick={handleSaveOrganization}
            disabled={isUpdatingOrg}
          >
            <Save className="w-4 h-4" />
            {isUpdatingOrg ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      )}
    </div>
  );
};

export default AdminSettings;
