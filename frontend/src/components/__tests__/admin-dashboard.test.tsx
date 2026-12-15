import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import AdminDashboard from '@/pages/admin/Dashboard';
import type { useRecentAuditLogs } from '@/hooks/useAudit';
import { ThemeProvider } from '../theme-provider';

const mockRecentAuditLogs = vi.fn((..._args: Parameters<typeof useRecentAuditLogs>) => ({
  data: [],
  isLoading: false,
}));

vi.mock('@/hooks/useAudit', () => ({
  useRecentAuditLogs: (...args: Parameters<typeof useRecentAuditLogs>) => mockRecentAuditLogs(...args),
  formatAuditAction: (action: string) => action,
}));
vi.mock('@/hooks/useOrganizations', () => ({
  useUnitCompletionStats: () => ({ data: [], isLoading: false }),
  useAnalyticsSummary: () => ({
    data: {
      total_organizations: 1,
      total_units: 4,
      total_members: 12,
      total_users: 15,
      total_assignments: 3,
      completed_assignments: 1,
      in_progress_assignments: 1,
      pending_assignments: 1,
      overall_completion_rate: 33.3,
      pending_accomplishments: 4,
      pending_join_requests: 2,
    },
    isLoading: false,
  }),
}));

afterEach(() => {
  cleanup();
  mockRecentAuditLogs.mockClear();
});

it('renders dashboard metrics from aggregated analytics summary and requests 5 recent logs', () => {
  render(
    <MemoryRouter>
      <ThemeProvider>
        <AdminDashboard />
      </ThemeProvider>
    </MemoryRouter>
  );

  expect(screen.getByText('15')).toBeInTheDocument();
  expect(screen.getByText('33%')).toBeInTheDocument();
  expect(screen.getByText('1 completed')).toBeInTheDocument();
  expect(screen.getByText('Active Evaluations')).toBeInTheDocument();
  expect(screen.getByText('2')).toBeInTheDocument();
  expect(screen.getByText('4')).toBeInTheDocument();
  expect(mockRecentAuditLogs).toHaveBeenCalledWith(undefined, 5);
});
