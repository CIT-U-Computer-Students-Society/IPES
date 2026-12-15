import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminLayout from "@/components/layout/AdminLayout";
import OfficerLayout from "@/components/layout/OfficerLayout";
import AdminAssignments from "@/pages/admin/Assignments";
import AdminAuditLog from "@/pages/admin/AuditLog";
import AdminSettings from "@/pages/admin/Settings";
import NotFound from "@/pages/NotFound";
import { ThemeProvider } from "@/components/theme-provider";

function mockViewportWidth(width: number) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => {
      const maxMatch = query.match(/max-width:\s*(\d+)px/);
      const minMatch = query.match(/min-width:\s*(\d+)px/);
      let matches = false;
      if (maxMatch) matches = width <= Number(maxMatch[1]);
      if (minMatch) matches = width >= Number(minMatch[1]);
      return {
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  });
}

vi.mock("@/contexts/OrganizationContext", () => ({
  useOrganizationState: () => ({ activeOrganizationId: 1 }),
  useOrganization: () => ({ currentOrganization: { id: 1, name: "Research Society" } }),
}));

const mockCurrentUser = {
  id: 1,
  email: "alex@cit.edu",
  first_name: "Alex",
  last_name: "Rivera",
  memberships: [
    {
      id: 1,
      organization_id: 1,
      organization_name: "Research Society",
      unit_name: "Research Committee",
      position_name: "Chair",
      role: "Admin" as const,
      is_active: true,
    },
  ],
};

const mockCurrentMembership = {
  organization_id: 1,
  organization_name: "Research Society",
  organization_email: "research@cit.edu",
  role: "Admin" as const,
};

const mockOrganization = {
  id: 1,
  name: "Research Society",
  description: "CIT-U student research body",
  code: "RS-2026",
  email: "research@cit.edu",
};

const mockAnalyticsSummary = {
  pending_join_requests: 3,
  pending_accomplishments: 5,
};

vi.mock("@/hooks/useUsers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useUsers")>();
  return {
    ...actual,
    useCurrentUser: () => ({
      data: mockCurrentUser,
      isLoading: false,
      isError: false,
    }),
    useCurrentMembership: () => ({
      data: mockCurrentMembership,
    }),
    useLogout: () => ({ logout: vi.fn() }),
  };
});

vi.mock("@/hooks/useOrganizations", () => ({
  useAnalyticsSummary: () => ({
    data: mockAnalyticsSummary,
    isLoading: false,
  }),
  useOrganization: () => ({
    data: mockOrganization,
  }),
  useUpdateOrganization: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteOrganization: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/useEvaluations", () => ({
  useForms: () => ({
    data: [
      {
        id: 42,
        title: "Midterm Peer Evaluation",
        status: "Active",
        end_date: "2026-05-15",
        assignments_count: 2,
        completed_count: 1,
        in_progress_count: 0,
        pending_count: 1,
      },
    ],
    isLoading: false,
  }),
  usePaginatedAssignments: () => ({
    data: {
      count: 2,
      next: null,
      previous: null,
      results: [
        {
          id: 1,
          evaluator_email: "alice.member@cit.edu",
          evaluatee_email: "bob.officer@cit.edu",
          status: "Pending",
        },
        {
          id: 2,
          evaluator_email: "bob.officer@cit.edu",
          evaluatee_email: "alice.member@cit.edu",
          status: "Completed",
        },
      ],
    },
    isLoading: false,
    isFetching: false,
  }),
}));

vi.mock("@/hooks/useAudit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useAudit")>();
  return {
    ...actual,
    usePaginatedAuditLogs: () => ({
      data: {
        count: 1,
        next: null,
        previous: null,
        results: [
          {
            id: 7,
            user_id: 1,
            user_email: "alex@cit.edu",
            user_name: "Alex Rivera",
            action: "user.login",
            datetime: new Date().toISOString(),
            ip_address: "192.168.1.42",
          },
        ],
      },
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }),
    useAuditStats: () => ({
      data: { total_logins: 4, total_updates: 2, total_creations: 1, active_users: 3 },
      isLoading: false,
    }),
  };
});

vi.mock("@/components/ProfileEditorDialog", () => ({
  ProfileEditorDialog: ({ children }: { children: React.ReactNode }) => children,
}));

describe("Vertical & Mobile Responsive Layouts (M3 Adaptive)", () => {
  beforeEach(() => {
    mockViewportWidth(390);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders AdminLayout M3 bottom nav, rail, pending badges, and opens More drawer", () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/admin/dashboard"]}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route path="dashboard" element={<h1>Admin Home</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    const bottomNav = screen.getByTestId("admin-bottom-nav");
    expect(bottomNav).toBeInTheDocument();
    expect(screen.getByTestId("admin-nav-rail")).toBeInTheDocument();
    expect(bottomNav).toHaveTextContent("Home");
    expect(bottomNav).toHaveTextContent("Org");
    expect(bottomNav).toHaveTextContent("3");
    expect(bottomNav).toHaveTextContent("Reviews");
    expect(bottomNav).toHaveTextContent("5");
    expect(bottomNav).toHaveTextContent("Matrix");

    const moreButtons = screen.getAllByRole("button", { name: "More admin destinations" });
    fireEvent.click(moreButtons[0]);
    expect(screen.getByText("Admin Tools")).toBeInTheDocument();
    expect(screen.getByText("My Space (Member View)")).toBeInTheDocument();
  });

  it("renders OfficerLayout M3 bottom nav and navigation rail", () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/member/dashboard"]}>
          <Routes>
            <Route path="/member" element={<OfficerLayout />}>
              <Route path="dashboard" element={<h1>Member Home</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    const bottomNav = screen.getByTestId("officer-bottom-nav");
    expect(bottomNav).toBeInTheDocument();
    expect(screen.getByTestId("officer-nav-rail")).toBeInTheDocument();
    expect(bottomNav).toHaveTextContent("Home");
    expect(bottomNav).toHaveTextContent("Evaluate");
    expect(bottomNav).toHaveTextContent("Results");
    expect(bottomNav).toHaveTextContent("Portfolio");
  });

  it("drills down into the Assignment Matrix on phone viewports and returns cleanly", () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <AdminAssignments />
        </MemoryRouter>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByText("Midterm Peer Evaluation"));
    const backBtn = screen.getByRole("button", { name: /back to cycles/i });
    expect(backBtn).toBeInTheDocument();
    expect(screen.getAllByText("alice.member@cit.edu").length).toBeGreaterThan(0);

    fireEvent.click(backBtn);
    expect(screen.queryByRole("button", { name: /back to cycles/i })).not.toBeInTheDocument();
  });

  it("renders AuditLog as a chronological Event Timeline on compact viewports", () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <AdminAuditLog />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Alex Rivera")).toBeInTheDocument();
    expect(screen.getByText("192.168.1.42")).toBeInTheDocument();
  });

  it("renders Settings with Mantine Accordion sections and a single Save Changes button", () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <AdminSettings />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText("Organization Profile & Sender Email")).toBeInTheDocument();
    expect(screen.getByText("Notification Reminders")).toBeInTheDocument();
    expect(screen.getByText("Danger Zone")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Save Changes" })).toHaveLength(1);
  });

  it("renders NotFound with accessible Return to Home router link", () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/missing-page"]}>
          <NotFound />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /return to home/i })).toHaveAttribute("href", "/");
  });
});
