import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuditLog from '@/pages/admin/AuditLog';
import { OrganizationProvider } from '@/contexts/OrganizationContext';
import { ThemeProvider } from '../theme-provider';
import type { AuditLog as AuditLogType } from '@/hooks/useAudit';
import { api } from '@/lib/api';
import { toast } from '@/lib/notifications';

let mockAuditState = {
  data: { count: 0, next: null, previous: null, results: [] as AuditLogType[] } as
    | { count: number; next: string | null; previous: string | null; results: AuditLogType[] }
    | undefined,
  isLoading: false,
  isFetching: false,
  isError: false,
  error: null as Error | null,
  refetch: vi.fn(),
};

vi.mock('@/hooks/useAudit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useAudit')>();
  return {
    ...actual,
    usePaginatedAuditLogs: () => mockAuditState,
    useAuditStats: () => ({ data: undefined, isLoading: false }),
  };
});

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

describe('AuditLog page state rendering (#265)', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('activeOrganizationId', '1');
    mockAuditState = {
      data: { count: 0, next: null, previous: null, results: [] },
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders loading spinner when query is loading', () => {
    mockAuditState.isLoading = true;
    mockAuditState.data = undefined;
    const wrapper = createWrapper();
    const { container } = render(<AuditLog />, { wrapper });

    expect(container.querySelector('[data-ipes-spinner="loading"]')).toBeInTheDocument();
  });

  it('renders error state with retry button and avoids empty state on failure', () => {
    mockAuditState.isLoading = false;
    mockAuditState.isError = true;
    mockAuditState.error = new Error('HTTP 500: Internal Server Error');
    mockAuditState.data = undefined;

    const wrapper = createWrapper();
    render(<AuditLog />, { wrapper });

    expect(screen.getByText('Failed to load audit history')).toBeInTheDocument();
    expect(screen.getByText('HTTP 500: Internal Server Error')).toBeInTheDocument();
    expect(screen.queryByText('No audit logs found')).not.toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    fireEvent.click(retryBtn);
    expect(mockAuditState.refetch).toHaveBeenCalledTimes(1);
  });

  it('renders successful empty state when no audit events exist', () => {
    mockAuditState.isLoading = false;
    mockAuditState.isError = false;
    mockAuditState.data = { count: 0, next: null, previous: null, results: [] };

    const wrapper = createWrapper();
    render(<AuditLog />, { wrapper });

    expect(screen.getByText('No audit logs found')).toBeInTheDocument();
    expect(screen.getByText('Try adjusting your search or filters')).toBeInTheDocument();
    expect(screen.queryByText('Failed to load audit history')).not.toBeInTheDocument();
  });

  it('renders audit events and summary cards when data is present', () => {
    mockAuditState.isLoading = false;
    mockAuditState.isError = false;
    mockAuditState.data = {
      count: 2,
      next: null,
      previous: null,
      results: [
        {
          id: 1,
          user_id: 10,
          user_email: 'admin@cit.edu',
          user_name: 'Admin User',
          action: 'user.login',
          datetime: new Date().toISOString(),
          ip_address: '127.0.0.1',
        },
        {
          id: 2,
          user_id: 11,
          user_email: 'editor@cit.edu',
          user_name: 'Editor User',
          action: 'evaluation.form_created',
          datetime: new Date().toISOString(),
          ip_address: '127.0.0.1',
        },
      ],
    };

    const wrapper = createWrapper();
    render(<AuditLog />, { wrapper });

    expect(screen.getByText('Admin User')).toBeInTheDocument();
    expect(screen.getByText('Editor User')).toBeInTheDocument();
    expect(screen.getByText('Logins')).toBeInTheDocument();
    expect(screen.getByText('Creations')).toBeInTheDocument();
  });

  it('renders form identity and role-change details in audit table badges (#264)', () => {
    mockAuditState.isLoading = false;
    mockAuditState.isError = false;
    mockAuditState.data = {
      count: 2,
      next: null,
      previous: null,
      results: [
        {
          id: 1,
          user_id: 10,
          user_email: 'admin@cit.edu',
          user_name: 'Admin User',
          action: 'evaluation.form_created (form_title=Annual Review, form_id=7)',
          datetime: new Date().toISOString(),
          ip_address: '127.0.0.1',
        },
        {
          id: 2,
          user_id: 11,
          user_email: 'admin@cit.edu',
          user_name: 'Admin User',
          action: 'user.updated (target_user_email=target@example.test, detail=Role changed to Admin in A)',
          datetime: new Date().toISOString(),
          ip_address: '127.0.0.1',
        },
      ],
    };

    const wrapper = createWrapper();
    render(<AuditLog />, { wrapper });

    expect(screen.getByText(/Annual Review/)).toBeInTheDocument();
    expect(screen.getByText(/target@example\.test/)).toBeInTheDocument();
    expect(screen.getByText(/Role changed to Admin in A/)).toBeInTheDocument();
  });

  it('releases the CSV export lock and notifies immediately without waiting for the checkmark reveal', async () => {
    vi.useFakeTimers();
    const blob = new Blob(['id,action\n1,user.login'], { type: 'text/csv' });
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      blob: async () => blob,
    } as Response);
    const toastSpy = vi.spyOn(toast, 'success').mockImplementation(() => '');
    const originalCreateObjectURL = window.URL.createObjectURL;
    const originalRevokeObjectURL = window.URL.revokeObjectURL;
    window.URL.createObjectURL = vi.fn(() => 'blob:audit-log');
    window.URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      const wrapper = createWrapper();
      render(<AuditLog />, { wrapper });

      const exportBtn = screen.getByRole('button', { name: /export log/i });
      await act(async () => {
        fireEvent.click(exportBtn);
        await Promise.resolve();
      });

      expect(exportBtn).not.toBeDisabled();
      expect(toastSpy).toHaveBeenCalledWith('Export Successful', expect.anything());
      expect(exportBtn).toHaveTextContent('Exported');
      expect(exportBtn.querySelector('[data-ipes-spinner="success"]')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(exportBtn).toHaveTextContent('Export Log');
    } finally {
      window.URL.createObjectURL = originalCreateObjectURL;
      window.URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
