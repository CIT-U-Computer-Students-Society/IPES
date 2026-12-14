/**
 * Assignment-related hooks — queries and mutations for EvaluationAssignment.
 */

import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fetchAllPages, fetchPage } from '@/lib/pagination';
import { useOrganizationState } from '@/contexts/OrganizationContext';
import type { EvaluationAssignment, EvaluationSubmitData, MyPerformanceData } from './types';

// Fetch all assignments
export const useAssignments = (
  params?: { status?: string; form_id?: number; organization_id?: number; evaluator_id?: number },
  options?: { enabled?: boolean }
) => {
  const { activeOrganizationId } = useOrganizationState();
  const effectiveParams = { ...params, organization_id: params?.organization_id || activeOrganizationId || undefined };

  const queryString = Object.keys(effectiveParams).length > 0
    ? '?' + new URLSearchParams(
      Object.entries(effectiveParams)
        .filter(([, v]) => v !== undefined)
        .reduce((acc, [k, v]) => ({ ...acc, [k]: String(v) }), {})
    ).toString()
    : '';

  return useQuery({
    queryKey: ['assignments', effectiveParams],
    queryFn: () => fetchAllPages<EvaluationAssignment>(`/assignments/${queryString}`),
    enabled: options?.enabled ?? true,
  });
};

// Fetch a single server-paginated page of assignments
export const usePaginatedAssignments = (
  params?: {
    status?: string;
    form_id?: number;
    organization_id?: number;
    evaluator_id?: number;
    page?: number;
    page_size?: number;
  },
  options?: { enabled?: boolean }
) => {
  const { activeOrganizationId } = useOrganizationState();
  const effectiveOrgId = params?.organization_id || activeOrganizationId || undefined;
  const page = params?.page ?? 1;
  const pageSize = params?.page_size ?? 25;

  const searchParams = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (effectiveOrgId !== undefined) searchParams.set('organization_id', String(effectiveOrgId));
  if (params?.form_id !== undefined) searchParams.set('form_id', String(params.form_id));
  if (params?.status) searchParams.set('status', params.status);
  if (params?.evaluator_id !== undefined) searchParams.set('evaluator_id', String(params.evaluator_id));

  return useQuery({
    queryKey: [
      'assignments',
      'paginated',
      effectiveOrgId ?? null,
      params?.form_id ?? null,
      params?.status ?? null,
      params?.evaluator_id ?? null,
      page,
      pageSize,
    ],
    queryFn: () => fetchPage<EvaluationAssignment>(`/assignments/?${searchParams.toString()}`),
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
  });
};

// Fetch pending assignments for current user
export const useMyPendingEvaluations = (params?: { organization_id?: number }) => {
  const { activeOrganizationId } = useOrganizationState();
  const orgId = params?.organization_id || activeOrganizationId;

  return useQuery({
    queryKey: ['assignments', 'my_pending', orgId],
    queryFn: () => {
      const url = orgId ? `/assignments/my_pending/?organization_id=${orgId}` : '/assignments/my_pending/';
      return fetchAllPages<EvaluationAssignment>(url);
    },
  });
};

// Fetch my completed evaluations
export const useMyCompletedEvaluations = (params?: { organization_id?: number }) => {
  const { activeOrganizationId } = useOrganizationState();
  const orgId = params?.organization_id || activeOrganizationId;

  return useQuery({
    queryKey: ['assignments', 'my_completed', orgId],
    queryFn: () => {
      const url = orgId ? `/assignments/my_completed/?organization_id=${orgId}` : '/assignments/my_completed/';
      return fetchAllPages<EvaluationAssignment>(url);
    },
  });
};

// Fetch aggregated performance data
export const useMyPerformance = (formId?: number, organizationId?: number) => {
  const { activeOrganizationId } = useOrganizationState();
  const orgId = organizationId || activeOrganizationId;

  return useQuery({
    queryKey: ['assignments', 'my_performance', formId, orgId],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (formId) params.append('form_id', String(formId));
      if (orgId) params.append('organization_id', String(orgId));

      const queryString = params.toString() ? `?${params.toString()}` : '';
      const response = await api.get(`/assignments/my_performance/${queryString}`);
      return response.json() as Promise<MyPerformanceData>;
    },
  });
};

// Fetch single assignment
export const useAssignment = (id: number) => {
  const { activeOrganizationId } = useOrganizationState();
  return useQuery({
    queryKey: ['assignments', activeOrganizationId, id],
    queryFn: async () => {
      const response = await api.get(`/assignments/${id}/`);
      return response.json() as Promise<EvaluationAssignment>;
    },
    enabled: !!id,
  });
};

// Submit evaluation
export const useSubmitEvaluation = () => {
  const queryClient = useQueryClient();

  return useMutation<EvaluationAssignment, Error, { id: number; data: EvaluationSubmitData }>({
    mutationFn: async ({ id, data }) => {
      const response = await api.post(`/assignments/${id}/submit/`, data);
      return response.json() as Promise<EvaluationAssignment>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignments', 'my_pending'] });
      queryClient.invalidateQueries({ queryKey: ['forms'] });
      queryClient.invalidateQueries({ queryKey: ['organizations', 'analytics'] });
      queryClient.invalidateQueries({ queryKey: ['organizations', 'unit-completion'] });
    },
  });
};
