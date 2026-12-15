/**
 * Portfolio API Hooks
 * 
 * Hooks for accomplishment management and verification
 */

import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fetchAllPages, fetchPage } from '@/lib/pagination';
import { useOrganizationState } from '@/contexts/OrganizationContext';

// Accomplishment types
export interface Accomplishment {
  id: number;
  user_id: number;
  user_name?: string;
  organization_id: number;
  title: string;
  description: string;
  type: 'award' | 'certification' | 'project' | 'training' | 'presentation' | 'publication' | 'other';
  date_completed: string;
  proof_link?: string;
  status: 'Pending' | 'Verified' | 'Rejected';
  verified_by?: number;
  verified_by_name?: string;
  verified_at?: string;
  comments?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AccomplishmentCreate {
  title: string;
  description: string;
  type: Accomplishment['type'];
  date_completed: string;
  proof_link?: string;
}

export interface AccomplishmentCreateResponse {
  id: number;
  title: string;
  description: string;
  type: Accomplishment['type'];
  date_completed: string;
  proof_link?: string | null;
}

export interface AccomplishmentUpdateResponse {
  title: string;
  description: string;
  type: Accomplishment['type'];
  date_completed: string;
  proof_link?: string | null;
}

export interface AccomplishmentVerify {
  status: 'Verified' | 'Rejected';
  comments?: string;
}

// ===== Fetch Hooks =====

export interface EvaluateeProfile {
  evaluatee_name: string;
  unit_name: string | null;
  position_name: string | null;
  accomplishments: Accomplishment[];
}

export interface AccomplishmentSummary {
  total: number;
  verified: number;
  pending: number;
  rejected: number;
  by_type: Record<string, number>;
}

// Fetch server-paginated accomplishments
export const usePaginatedAccomplishments = (params?: {
  status?: string;
  type?: string;
  q?: string;
  user_id?: number;
  organization_id?: number;
  page?: number;
  page_size?: number;
}) => {
  const { activeOrganizationId } = useOrganizationState();
  const effectiveOrgId = params?.organization_id ?? (activeOrganizationId ?? undefined);
  const page = params?.page ?? 1;
  const pageSize = params?.page_size ?? 25;

  const searchParams = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (effectiveOrgId !== undefined) searchParams.set('organization_id', String(effectiveOrgId));
  if (params?.status) searchParams.set('status', params.status);
  if (params?.type) searchParams.set('type', params.type);
  if (params?.q && params.q.trim()) searchParams.set('q', params.q.trim());
  if (params?.user_id !== undefined) searchParams.set('user_id', String(params.user_id));

  return useQuery({
    queryKey: [
      'accomplishments',
      'paginated',
      effectiveOrgId ?? null,
      params?.status ?? 'all',
      params?.type ?? null,
      params?.q?.trim() || '',
      params?.user_id ?? null,
      page,
      pageSize,
    ],
    queryFn: () => fetchPage<Accomplishment>(`/accomplishments/?${searchParams.toString()}`),
    placeholderData: keepPreviousData,
  });
};

// Fetch aggregated accomplishment summary counts (admin)
export const useAccomplishmentSummary = (organizationId?: number) => {
  const { activeOrganizationId } = useOrganizationState();
  const effectiveOrgId = organizationId ?? (activeOrganizationId ?? undefined);
  const queryString = effectiveOrgId !== undefined ? `?organization_id=${effectiveOrgId}` : '';

  return useQuery({
    queryKey: ['accomplishments', 'summary', effectiveOrgId ?? null],
    queryFn: async () => {
      const response = await api.get(`/accomplishments/summary/${queryString}`);
      return response.json() as Promise<AccomplishmentSummary>;
    },
    enabled: Boolean(effectiveOrgId),
  });
};

// Fetch all accomplishments
export const useAccomplishments = (params?: { status?: string; type?: string; user_id?: number; organization_id?: number }) => {
  const queryString = params
    ? '?' + new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined).reduce((acc, [k, v]) => ({ ...acc, [k]: String(v) }), {})
    ).toString()
    : '';

  return useQuery({
    queryKey: ['accomplishments', params],
    queryFn: () => fetchAllPages<Accomplishment>(`/accomplishments/${queryString}`),
  });
};

// Fetch my accomplishments (current user)
export const useMyAccomplishments = () => {
  const { activeOrganizationId } = useOrganizationState();
  const queryString = activeOrganizationId ? `?organization_id=${activeOrganizationId}` : '';

  return useQuery({
    queryKey: ['accomplishments', 'my', activeOrganizationId],
    queryFn: () => fetchAllPages<Accomplishment>(`/accomplishments/my/${queryString}`),
  });
};

// Fetch pending accomplishments (admin)
export const usePendingAccomplishments = (
  organizationId?: number,
  options?: { enabled?: boolean }
) => {
  const { activeOrganizationId } = useOrganizationState();
  const effectiveOrgId = organizationId || activeOrganizationId;
  const queryString = effectiveOrgId ? `?organization_id=${effectiveOrgId}` : '';
  const isEnabled = options?.enabled ?? true;

  return useQuery({
    queryKey: ['accomplishments', 'pending', effectiveOrgId],
    queryFn: () => fetchAllPages<Accomplishment>(`/accomplishments/pending/${queryString}`),
    enabled: Boolean(effectiveOrgId) && isEnabled,
  });
};

// Fetch single accomplishment
export const useAccomplishment = (id: number) => {
  return useQuery({
    queryKey: ['accomplishments', id],
    queryFn: async () => {
      const response = await api.get(`/accomplishments/${id}/`);
      return response.json() as Promise<Accomplishment>;
    },
    enabled: !!id,
  });
};

// Filter by type
export const useAccomplishmentsByType = (type: Accomplishment['type']) => {
  return useQuery({
    queryKey: ['accomplishments', 'by_type', type],
    queryFn: () => fetchAllPages<Accomplishment>(`/accomplishments/by_type/?type=${type}`),
    enabled: !!type,
  });
};

// Fetch an evaluatee's profile (unit, position, verified accomplishments) for an evaluation form
export const useEvaluateeProfile = (userId: number | undefined, organizationId: number | undefined) => {
  return useQuery({
    queryKey: ['evaluatee-profile', userId, organizationId],
    queryFn: async () => {
      const response = await api.get(
        `/accomplishments/evaluatee_profile/?user_id=${userId}&organization_id=${organizationId}`
      );
      return response.json() as Promise<EvaluateeProfile>;
    },
    enabled: !!userId && !!organizationId,
  });
};

// ===== Mutation Hooks =====

// Create accomplishment
export const useCreateAccomplishment = () => {
  const queryClient = useQueryClient();

  return useMutation<AccomplishmentCreateResponse, Error, AccomplishmentCreate>({
    mutationFn: async (data: AccomplishmentCreate) => {
      const response = await api.post('/accomplishments/', data);
      return response.json() as Promise<AccomplishmentCreateResponse>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accomplishments'] });
      queryClient.invalidateQueries({ queryKey: ['accomplishments', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['organizations', 'analytics'] });
    },
  });
};

// Update accomplishment
export const useUpdateAccomplishment = () => {
  const queryClient = useQueryClient();

  return useMutation<AccomplishmentUpdateResponse, Error, { id: number; data: Partial<AccomplishmentCreate> }>({
    mutationFn: async ({ id, data }) => {
      const response = await api.patch(`/accomplishments/${id}/`, data);
      return response.json() as Promise<AccomplishmentUpdateResponse>;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['accomplishments'] });
      queryClient.invalidateQueries({ queryKey: ['accomplishments', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['accomplishments', variables.id] });
    },
  });
};

// Delete accomplishment
export const useDeleteAccomplishment = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, number>({
    mutationFn: async (id: number) => {
      await api.delete(`/accomplishments/${id}/`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accomplishments'] });
      queryClient.invalidateQueries({ queryKey: ['accomplishments', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['organizations', 'analytics'] });
    },
  });
};

// Verify accomplishment (admin)
export const useVerifyAccomplishment = () => {
  const queryClient = useQueryClient();

  return useMutation<Accomplishment, Error, { id: number; data: AccomplishmentVerify }>({
    mutationFn: async ({ id, data }) => {
      const response = await api.post(`/accomplishments/${id}/verify/`, data);
      return response.json() as Promise<Accomplishment>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accomplishments'] });
      queryClient.invalidateQueries({ queryKey: ['accomplishments', 'pending'] });
      queryClient.invalidateQueries({ queryKey: ['organizations', 'analytics'] });
    },
  });
};
