/**
 * Form-related hooks — queries and mutations for EvaluationForm CRUD & lifecycle.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fetchAllPages } from '@/lib/pagination';
import { useOrganizationState } from '@/contexts/OrganizationContext';
import type {
  EvaluationForm,
  EvaluationFormStatus,
  Question,
  QuestionSyncItem,
} from './types';

// Fetch all forms
export const useForms = (params?: { status?: EvaluationFormStatus; organization_id?: number }) => {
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
    queryKey: ['forms', effectiveParams],
    queryFn: () => fetchAllPages<EvaluationForm>(`/forms/${queryString}`),
  });
};

// Fetch single form with questions
export const useForm = (id: number) => {
  const { activeOrganizationId } = useOrganizationState();
  return useQuery({
    queryKey: ['forms', activeOrganizationId, id],
    queryFn: async () => {
      const response = await api.get(`/forms/${id}/`);
      return response.json() as Promise<EvaluationForm>;
    },
    enabled: !!id,
  });
};

// Fetch form questions
export const useFormQuestions = (formId: number) => {
  const { activeOrganizationId } = useOrganizationState();
  return useQuery({
    queryKey: ['forms', activeOrganizationId, formId, 'questions'],
    queryFn: async () => {
      const response = await api.get(`/forms/${formId}/questions/`);
      return response.json() as Promise<Question[]>;
    },
    enabled: !!formId,
    staleTime: 0,
  });
};

// Fetch completed assignment count for a form (for edit warning)
export const useFormCompletedCount = (formId: number) => {
  const { activeOrganizationId } = useOrganizationState();
  return useQuery({
    queryKey: ['forms', activeOrganizationId, formId, 'completed_count'],
    queryFn: async () => {
      const response = await api.get(`/forms/${formId}/completed_count/`);
      return response.json() as Promise<{ completed_count: number }>;
    },
    enabled: !!formId,
  });
};

// Atomically sync a form's full ordered question list
export const useSyncFormQuestions = () => {
  const queryClient = useQueryClient();

  return useMutation<
    { questions: Question[]; assignments_reset: number },
    Error,
    { formId: number; questions: QuestionSyncItem[] }
  >({
    mutationFn: async ({ formId, questions }) => {
      const response = await api.put(`/forms/${formId}/sync-questions/`, { questions });
      return response.json() as Promise<{ questions: Question[]; assignments_reset: number }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
    },
  });
};

// Activate form (Draft -> Active)
export const useActivateForm = () => {
  const queryClient = useQueryClient();

  return useMutation<{ message: string; status: EvaluationFormStatus }, Error, number>({
    mutationFn: async (id: number) => {
      const response = await api.post(`/forms/${id}/activate/`);
      return response.json() as Promise<{ message: string; status: EvaluationFormStatus }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
    },
  });
};

// Deactivate form (Active -> Draft)
export const useDeactivateForm = () => {
  const queryClient = useQueryClient();

  return useMutation<{ message: string; status: EvaluationFormStatus }, Error, number>({
    mutationFn: async (id: number) => {
      const response = await api.post(`/forms/${id}/deactivate/`);
      return response.json() as Promise<{ message: string; status: EvaluationFormStatus }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
    },
  });
};

// Release results (Active -> Released)
export const useReleaseResults = () => {
  const queryClient = useQueryClient();

  return useMutation<{ message: string; status: EvaluationFormStatus }, Error, number>({
    mutationFn: async (id: number) => {
      const response = await api.post(`/forms/${id}/release_results/`);
      return response.json() as Promise<{ message: string; status: EvaluationFormStatus }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
    },
  });
};

// Duplicate form
export const useDuplicateForm = () => {
  const queryClient = useQueryClient();

  return useMutation<EvaluationForm, Error, number>({
    mutationFn: async (id: number) => {
      const response = await api.post(`/forms/${id}/duplicate/`);
      return response.json() as Promise<EvaluationForm>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
    },
  });
};

// Create form
export const useCreateForm = () => {
  const queryClient = useQueryClient();

  return useMutation<EvaluationForm, Error, Partial<EvaluationForm>>({
    mutationFn: async (data: Partial<EvaluationForm>) => {
      const response = await api.post('/forms/', data);
      return response.json() as Promise<EvaluationForm>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
    },
  });
};

// Update form
export const useUpdateForm = () => {
  const queryClient = useQueryClient();

  return useMutation<EvaluationForm, Error, { id: number; data: Partial<EvaluationForm> }>({
    mutationFn: async ({ id, data }) => {
      const response = await api.patch(`/forms/${id}/`, data);
      return response.json() as Promise<EvaluationForm>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
    },
  });
};

// Delete form
export const useDeleteForm = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, number>({
    mutationFn: async (id: number) => {
      await api.delete(`/forms/${id}/`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
    },
  });
};

// Fetch form analytics
export const useFormAnalytics = (formId: number | undefined) => {
  const { activeOrganizationId } = useOrganizationState();
  return useQuery({
    queryKey: ['forms', activeOrganizationId, formId, 'analytics'],
    queryFn: async () => {
      const response = await api.get(`/forms/${formId}/analytics/`);
      return response.json() as Promise<FormAnalytics>;
    },
    enabled: !!formId,
  });
};

export type FormAnalytics = {
  form_details: {
    title: string;
    description: string;
    created_at: string | null;
    end_date: string | null;
    status: EvaluationFormStatus;
  };
  overall_score: number;
  total_evaluations: number;
  participation_rate: number;
  category_data: { name: string; score: number }[];
  trend_data: { month: string; score: number }[];
  top_performers: { rank: number; name: string; unit: string; score: number; trend: string }[];
  unit_breakdown: { unit: string; members: number; avgScore: number; completion: number }[];
  unit_data: { name: string; value: number; color: string }[];
  raw_data: {
    evaluator_name: string;
    evaluatee_name: string;
    question_text: string;
    score: number | null;
    text_response: string | null;
    submitted_at: string | null;
  }[];
};

export const useExportFormAnalytics = () => useMutation({
  mutationFn: async (formId: number) => {
    const response = await api.get(`/forms/${formId}/analytics_export/`);
    return response.json() as Promise<FormAnalytics>;
  },
});
