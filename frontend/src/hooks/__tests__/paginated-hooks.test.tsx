import type { ReactNode } from 'react';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { fetchAllPages } from '@/lib/pagination';
import {
  useAccomplishments, useMyAccomplishments, usePendingAccomplishments, useAccomplishmentsByType,
} from '../usePortfolio';
import {
  useAssignments, useMyPendingEvaluations, useMyCompletedEvaluations,
} from '../evaluations/useAssignmentHooks';
import { useForms } from '../evaluations/useFormHooks';
import { useFormRules } from '../evaluations/useRuleHooks';
import { useUsers } from '../useUsers';
import { useOrganizationUnits } from '../organizations/useUnitHooks';
import { usePositionTypes } from '../organizations/usePositionHooks';
import { usePendingJoinRequests } from '../organizations/useMembershipHooks';
import { useAuditLogs } from '../useAudit';

vi.mock('@/lib/pagination', () => ({ fetchAllPages: vi.fn() }));
vi.mock('@/contexts/OrganizationContext', () => ({
  useOrganizationState: () => ({ activeOrganizationId: 1 }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const cases: Array<[string, () => { data: unknown }, string]> = [
  ['useAccomplishments', useAccomplishments, '/accomplishments/'],
  ['useMyAccomplishments', useMyAccomplishments, '/accomplishments/my/?organization_id=1'],
  ['usePendingAccomplishments', () => usePendingAccomplishments(1), '/accomplishments/pending/?organization_id=1'],
  ['useAccomplishmentsByType', () => useAccomplishmentsByType('project'), '/accomplishments/by_type/?type=project'],
  ['useAssignments', () => useAssignments({ form_id: 1 }), '/assignments/?form_id=1&organization_id=1'],
  ['useMyPendingEvaluations', useMyPendingEvaluations, '/assignments/my_pending/?organization_id=1'],
  ['useMyCompletedEvaluations', useMyCompletedEvaluations, '/assignments/my_completed/?organization_id=1'],
  ['useForms', () => useForms({ organization_id: 1 }), '/forms/?organization_id=1'],
  ['useFormRules', () => useFormRules(5), '/assignment-rules/?form_id=5'],
  ['useUsers', () => useUsers({ organization_id: 1 }), '/users/?organization_id=1'],
  ['useOrganizationUnits', () => useOrganizationUnits(1), '/units/?organization_id=1'],
  ['usePositionTypes', () => usePositionTypes(1), '/positions/?organization_id=1'],
  ['usePendingJoinRequests', () => usePendingJoinRequests(1), '/join-requests/?organization_id=1&status=Pending'],
  ['useAuditLogs', () => useAuditLogs({ organization_id: 42 }), '/audit/?organization_id=42'],
];

it.each(cases)('%s returns all records from fetchAllPages', async (_, useHook, endpoint) => {
  const records = Array.from({ length: 21 }, (_, index) => ({ id: index + 1 }));
  vi.mocked(fetchAllPages).mockResolvedValue(records);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  const { result } = renderHook(useHook, { wrapper });

  await waitFor(() => expect(result.current.data).toEqual(records));
  expect(fetchAllPages).toHaveBeenCalledExactlyOnceWith(endpoint);
});
