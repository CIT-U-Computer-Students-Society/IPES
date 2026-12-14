import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OrganizationProvider,
  useOrganizationState,
} from '@/contexts/OrganizationContext';
import AdminAccomplishments from '@/pages/admin/AdminAccomplishments';
import AdminAnalytics from '@/pages/admin/Analytics';
import EvaluationFormPage from '@/pages/officer/EvaluationForm';
import { ThemeProvider } from '../theme-provider';
import type { Accomplishment } from '@/hooks/usePortfolio';
import type { EvaluationAssignment } from '@/hooks/evaluations/types';

const state = vi.hoisted(() => ({
  currentUser: { id: 1, email: 'admin@cit.edu', first_name: 'Admin', last_name: 'One', memberships: [] },
  accomplishments: [] as Accomplishment[],
  formsError: false,
  analyticsError: false,
  assignment: null as EvaluationAssignment | null,
  assignmentError: null as Error | null,
  assignmentLoading: false,
  submitPending: false,
}));

vi.mock('@/hooks/useUsers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useUsers')>();
  return {
    ...actual,
    useCurrentUser: () => ({ data: state.currentUser, isLoading: false }),
  };
});

vi.mock('@/hooks/usePortfolio', () => ({
  useAccomplishments: () => ({
    data: state.accomplishments,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  usePaginatedAccomplishments: () => ({
    data: {
      count: state.accomplishments.length,
      next: null,
      previous: null,
      results: state.accomplishments,
    },
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useAccomplishmentSummary: () => ({
    data: undefined,
    isLoading: false,
  }),
  useVerifyAccomplishment: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useEvaluateeProfile: () => ({
    data: undefined,
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useEvaluations', () => ({
  useForms: () => ({
    data: state.formsError ? undefined : [{ id: 7, title: 'Cycle', status: 'Active', is_deleted: false }],
    isLoading: false,
    isError: state.formsError,
    error: state.formsError ? new Error('Forms service down') : null,
    refetch: vi.fn(),
  }),
  useForm: () => ({
    data: { id: 7, title: 'Peer Review', description: 'Cycle', status: 'Active', is_deleted: false },
    isLoading: false,
  }),
  useFormAnalytics: () => ({
    data: state.analyticsError ? undefined : undefined,
    isLoading: false,
    isError: state.analyticsError,
    error: state.analyticsError ? new Error('Analytics failed') : null,
    refetch: vi.fn(),
  }),
  useExportFormAnalytics: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useAssignment: () => ({
    data: state.assignment,
    isLoading: state.assignmentLoading,
    error: state.assignmentError,
  }),
  useFormQuestions: () => ({
    data: [
      { id: 101, form_id: 7, text: 'Communication', weight: 1, input_type: 'rating', min_value: 1, max_value: 5, order: 1 },
    ],
    isLoading: false,
  }),
  useAssignmentResponses: () => ({
    data: [],
    isLoading: false,
  }),
  useStartEvaluation: () => ({ mutate: vi.fn(), isPending: false }),
  useSaveDraftResponses: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSubmitEvaluation: () => ({ mutateAsync: vi.fn(), isPending: state.submitPending }),
}));

function makeOrgWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <OrganizationProvider>{children}</OrganizationProvider>
      </QueryClientProvider>
    );
  };
}

describe('OrganizationContext synchronous storage & validation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('ignores corrupt non-positive localStorage values instead of producing NaN', () => {
    localStorage.setItem('activeOrganizationId', 'not-a-number');
    const { result } = renderHook(() => useOrganizationState(), { wrapper: makeOrgWrapper() });
    expect(result.current.activeOrganizationId).toBeNull();
    expect(localStorage.getItem('activeOrganizationId')).toBeNull();
  });

  it('persists activeOrganizationId to localStorage synchronously inside setActiveOrganizationId', () => {
    const { result } = renderHook(() => useOrganizationState(), { wrapper: makeOrgWrapper() });
    act(() => {
      result.current.setActiveOrganizationId(17);
      // Must already be written before effects flush so immediate API calls read the header
      expect(localStorage.getItem('activeOrganizationId')).toBe('17');
    });
    expect(result.current.activeOrganizationId).toBe(17);

    act(() => {
      result.current.clearOrganizationState();
      expect(localStorage.getItem('activeOrganizationId')).toBeNull();
    });
    expect(result.current.activeOrganizationId).toBeNull();
  });
});

describe('AdminAccomplishments self-review & rejection reason guards', () => {
  beforeEach(() => {
    localStorage.setItem('activeOrganizationId', '1');
    state.currentUser = { id: 1, email: 'admin@cit.edu', first_name: 'Admin', last_name: 'One', memberships: [] };
    state.accomplishments = [
      {
        id: 50,
        user_id: 1,
        user_name: 'Admin One',
        organization_id: 1,
        title: 'Self Submitted Award',
        description: 'Details',
        type: 'award',
        date_completed: '2026-04-01',
        status: 'Pending',
      },
    ];
  });

  afterEach(() => {
    cleanup();
  });

  it('blocks an admin from verifying or rejecting their own pending accomplishment', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <QueryClientProvider client={new QueryClient()}>
            <OrganizationProvider>
              <AdminAccomplishments />
            </OrganizationProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    const eyeBtn = screen.getAllByRole('button').find((b) => b.querySelector('svg.lucide-eye'));
    expect(eyeBtn).toBeTruthy();
    fireEvent.click(eyeBtn!);

    expect(
      screen.getByText(/You cannot verify or reject your own accomplishment/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Verify$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reject$/i })).not.toBeInTheDocument();
  });
});

describe('AdminAnalytics explicit error state', () => {
  beforeEach(() => {
    state.formsError = false;
    state.analyticsError = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('renders an actionable error banner instead of empty selection copy when analytics fails', () => {
    state.analyticsError = true;
    render(
      <ThemeProvider>
        <AdminAnalytics />
      </ThemeProvider>
    );

    expect(screen.getByText('Failed to load analytics')).toBeInTheDocument();
    expect(screen.getByText('Analytics failed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('EvaluationForm error reachability and read-only enforcement', () => {
  beforeEach(() => {
    state.assignment = null;
    state.assignmentError = null;
    state.assignmentLoading = false;
    state.submitPending = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('renders error screen when useAssignment errors (previously shadowed by loading guard)', () => {
    state.assignmentError = new Error('Assignment not found');
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <OrganizationProvider>
          <MemoryRouter initialEntries={['/member/evaluations/999']}>
            <ThemeProvider>
              <Routes>
                <Route path="/member/evaluations/:id" element={<EvaluationFormPage />} />
              </Routes>
            </ThemeProvider>
          </MemoryRouter>
        </OrganizationProvider>
      </QueryClientProvider>
    );

    expect(
      screen.getByText(/Could not load this evaluation/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Return to My Evaluations/i })
    ).toBeInTheDocument();
  });

  it('disables rating inputs when viewing a Completed assignment', () => {
    state.assignment = {
      id: 12,
      form_id: 7,
      form_title: 'Peer Review',
      form_status: 'Active',
      is_closed: false,
      evaluator_id: 1,
      evaluatee_id: 2,
      evaluatee_name: 'Jane Doe',
      status: 'Completed',
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <OrganizationProvider>
          <MemoryRouter initialEntries={['/member/evaluations/12']}>
            <ThemeProvider>
              <Routes>
                <Route path="/member/evaluations/:id" element={<EvaluationFormPage />} />
              </Routes>
            </ThemeProvider>
          </MemoryRouter>
        </OrganizationProvider>
      </QueryClientProvider>
    );

    // Move from Overview section (0) to Questions section (1)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    const radio = document.getElementById('q101-1') as HTMLInputElement | null;
    expect(radio).not.toBeNull();
    expect(radio).toBeDisabled();
  });
});
