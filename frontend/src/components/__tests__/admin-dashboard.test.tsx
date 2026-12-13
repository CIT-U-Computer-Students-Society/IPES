import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import AdminDashboard from '@/pages/admin/Dashboard';
import { ThemeProvider } from '../theme-provider';

vi.mock('@/hooks/useUsers', () => ({ useUsers: () => ({ data: [] }) }));
vi.mock('@/hooks/useEvaluations', () => ({
  useAssignments: () => ({
    data: [{ status: 'Completed' }, { status: 'Pending' }, { status: 'In Progress' }],
  }),
}));
vi.mock('@/hooks/usePortfolio', () => ({ usePendingAccomplishments: () => ({ data: [] }) }));
vi.mock('@/hooks/useAudit', () => ({ useRecentAuditLogs: () => ({ data: [] }) }));
vi.mock('@/hooks/useOrganizations', () => ({
  useUnitCompletionStats: () => ({ data: [] }),
  useAnalyticsSummary: () => ({ data: null }),
}));

afterEach(cleanup);

it('renders completion and active evaluation stats from assignments', () => {
  render(
    <MemoryRouter>
      <ThemeProvider>
        <AdminDashboard />
      </ThemeProvider>
    </MemoryRouter>
  );

  expect(screen.getByText('33%')).toBeInTheDocument();
  expect(screen.getByText('1 completed')).toBeInTheDocument();
  expect(screen.getByText('Active Evaluations')).toBeInTheDocument();
  expect(screen.getByText('2')).toBeInTheDocument();
});
