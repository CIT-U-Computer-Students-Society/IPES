import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminUsers from '@/pages/admin/Users';
import { OrganizationProvider } from '@/contexts/OrganizationContext';
import { ThemeProvider } from '../theme-provider';
import type { User } from '@/hooks/useUsers';

let mockUsersState: User[] = [];
let emptyList: 'units' | 'positions' | undefined;

vi.mock('@/hooks/useUsers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useUsers')>();
  return {
    ...actual,
    useCurrentUser: () => ({
      data: { id: 1, email: 'admin@cit.edu', first_name: 'Admin', last_name: 'User', memberships: [] },
    }),
    useUsers: () => ({
      data: mockUsersState,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    }),
  };
});

vi.mock('@/hooks/useOrganizations', () => ({
  useOrganizationUnits: () => ({
    data: emptyList === 'units' ? [] : [{ id: 10, name: 'Executive' }, { id: 11, name: 'Logistics' }],
    isLoading: false,
  }),
  usePositionTypes: () => ({
    data: emptyList === 'positions' ? [] : [{ id: 20, name: 'President' }, { id: 21, name: 'Officer' }],
    isLoading: false,
  }),
  useUpdateMembership: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useCreateMembership: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useRemoveMember: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useSetMemberRole: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <OrganizationProvider>{children}</OrganizationProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
  };
}

describe('AdminUsers role dialog live derivation (#276)', () => {
  beforeEach(() => {
    emptyList = undefined;
    localStorage.clear();
    localStorage.setItem('activeOrganizationId', '1');
    mockUsersState = [
      {
        id: 2,
        email: 'member@cit.edu',
        first_name: 'Member',
        last_name: 'User',
        is_active: true,
        date_joined: '2026-01-01T00:00:00Z',
        display_picture: '',
        memberships: [
          {
            id: 102,
            organization_id: 1,
            organization_name: 'Test Org',
            unit_id: 11,
            unit_name: 'Logistics',
            position_id: 21,
            position_name: 'Officer',
            position_rank: 2,
            role: 'Member',
            is_active: true,
          },
        ],
      },
    ];
  });

  afterEach(() => {
    cleanup();
  });

  it.each([
    ['units', 'Select unit...', /No units yet.*Add Unit/],
    ['positions', 'Select position...', /No positions yet.*Add Position Type/],
  ] as const)('shows creation guidance when opening the empty %s dropdown', async (list, placeholder, guidance) => {
    emptyList = list;
    const { container } = render(<AdminUsers />, { wrapper: createWrapper() });
    fireEvent.click(container.querySelector('.lucide-more-horizontal')!.closest('button')!);
    fireEvent.click(await screen.findByText('Manage Roles'));
    expect(screen.getByText(guidance)).not.toBeVisible();
    fireEvent.click(screen.getByPlaceholderText(placeholder));
    await waitFor(() => expect(screen.getByText(guidance)).toBeVisible());
    expect(screen.getByRole('button', { name: 'Add Role Assignment' })).toBeDisabled();
  });

  it('keeps organization admins active without showing an empty removable assignment', async () => {
    const membership = mockUsersState[0].memberships[0];
    Object.assign(membership, {
      id: null, role: 'Admin', unit_id: null, unit_name: null, position_id: null, position_name: null,
    });
    const { container } = render(<AdminUsers />, { wrapper: createWrapper() });
    const row = screen.getByText('member@cit.edu').closest('tr')!;
    expect(within(row).getByText('Admin')).toBeVisible();
    expect(within(row).getByText('Active')).toBeVisible();
    expect(within(row).getByText('Unassigned')).toBeVisible();
    fireEvent.click(container.querySelector('.lucide-more-horizontal')!.closest('button')!);
    fireEvent.click(await screen.findByText('Manage Roles'));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('No unit or position assigned.')).toBeVisible();
    expect(dialog.queryByTitle('Remove role')).toBeNull();
  });

  it('updates the open Manage Roles dialog assignments when directory query data changes', async () => {
    const wrapper = createWrapper();
    const { container, rerender } = render(<AdminUsers />, { wrapper });

    // Open row dropdown menu
    const moreBtn = container.querySelector('.lucide-more-horizontal')?.closest('button');
    expect(moreBtn).not.toBeNull();
    fireEvent.click(moreBtn!);

    // Click "Manage Roles"
    const manageRolesBtn = await screen.findByText('Manage Roles');
    fireEvent.click(manageRolesBtn);

    // Dialog should display Current Assignments: "Logistics" and "Officer"
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Manage Roles: Member User')).toBeInTheDocument();

    const assignmentsHeading = within(dialog).getByText('Current Assignments');
    const assignmentsContainer = assignmentsHeading.parentElement!;
    expect(within(assignmentsContainer).getByText('Logistics')).toBeInTheDocument();
    expect(within(assignmentsContainer).getByText('Officer')).toBeInTheDocument();

    // Directory refetches / query data updates while dialog remains open
    mockUsersState = [
      {
        ...mockUsersState[0],
        memberships: [
          {
            id: 102,
            organization_id: 1,
            organization_name: 'Test Org',
            unit_id: 11,
            unit_name: 'Logistics',
            position_id: 21,
            position_name: 'Officer',
            position_rank: 2,
            role: 'Member',
            is_active: true,
          },
          {
            id: 103,
            organization_id: 1,
            organization_name: 'Test Org',
            unit_id: 10,
            unit_name: 'Executive',
            position_id: 20,
            position_name: 'President',
            position_rank: 1,
            role: 'Admin',
            is_active: true,
          },
        ],
      },
    ];

    rerender(<AdminUsers />);

    // Dialog should dynamically reflect the newly added role without reopen
    expect(within(assignmentsContainer).getByText('Executive')).toBeInTheDocument();
    expect(within(assignmentsContainer).getByText('President')).toBeInTheDocument();
  });
});
