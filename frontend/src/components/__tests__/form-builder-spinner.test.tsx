import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminFormBuilder from '@/pages/admin/FormBuilder';
import { ThemeProvider } from '../theme-provider';
import type { AssignmentRule, EvaluationForm, Question } from '@/hooks/useEvaluations';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const formA: EvaluationForm = {
  id: 1,
  organization_id: 1,
  title: 'Alpha Draft Form',
  description: 'First draft',
  start_date: '2026-01-01',
  end_date: '2026-01-31',
  created_by: 1,
  status: 'Draft',
  is_deleted: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const formB: EvaluationForm = {
  ...formA,
  id: 2,
  title: 'Beta Draft Form',
  description: 'Second draft',
};

const questionsByForm: Record<number, Question[]> = {
  1: [
    {
      id: 10,
      form_id: 1,
      text: 'Original Alpha Question',
      input_type: 'rating',
      order: 1,
      weight: 1,
      is_required: true,
      min_value: 1,
      max_value: 5,
    },
  ],
  2: [
    {
      id: 20,
      form_id: 2,
      text: 'Original Beta Question',
      input_type: 'rating',
      order: 1,
      weight: 1,
      is_required: true,
      min_value: 1,
      max_value: 5,
    },
  ],
};

const rulesForFormA: AssignmentRule[] = [
  {
    id: 101,
    form_id: 1,
    evaluator_unit: 1,
    evaluator_unit_name: 'Research',
    evaluator_position: null,
    evaluator_position_name: null,
    evaluatee_unit: 2,
    evaluatee_unit_name: 'Logistics',
    evaluatee_position: null,
    evaluatee_position_name: null,
    exclude_self: true,
  },
  {
    id: 102,
    form_id: 1,
    evaluator_unit: 2,
    evaluator_unit_name: 'Logistics',
    evaluator_position: null,
    evaluator_position_name: null,
    evaluatee_unit: 1,
    evaluatee_unit_name: 'Research',
    evaluatee_position: null,
    evaluatee_position_name: null,
    exclude_self: true,
  },
];

const { mockSyncMutateAsync, mockDeleteRuleMutateAsync, noopMutation } = vi.hoisted(() => ({
  mockSyncMutateAsync: vi.fn(),
  mockDeleteRuleMutateAsync: vi.fn(),
  noopMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));

vi.mock('@/contexts/OrganizationContext', () => ({
  useOrganizationState: () => ({ activeOrganizationId: 1 }),
}));

vi.mock('@/hooks/useOrganizations', () => ({
  useOrganizationUnits: () => ({ data: [] }),
  usePositionTypes: () => ({ data: [] }),
}));

vi.mock('@/hooks/useEvaluations', () => ({
  useForms: () => ({ data: [formA, formB], isLoading: false }),
  useCreateForm: noopMutation,
  useUpdateForm: noopMutation,
  useDeleteForm: noopMutation,
  useDuplicateForm: noopMutation,
  useActivateForm: noopMutation,
  useDeactivateForm: noopMutation,
  useReleaseResults: noopMutation,
  useFormQuestions: (formId: number) => ({
    data: questionsByForm[formId] ?? [],
    isLoading: false,
  }),
  useSyncFormQuestions: () => ({
    isPending: false,
    mutateAsync: mockSyncMutateAsync,
  }),
  useFormCompletedCount: () => ({ data: { completed_count: 0 } }),
  useFormRules: (formId: number) => ({
    data: formId === 1 ? rulesForFormA : [],
    isLoading: false,
  }),
  useCreateRule: noopMutation,
  useDeleteRule: () => ({
    isPending: false,
    mutateAsync: mockDeleteRuleMutateAsync,
  }),
  useGenerateAssignments: noopMutation,
}));

function renderFormBuilder() {
  return render(
    <MemoryRouter initialEntries={['/admin/forms']}>
      <ThemeProvider>
        <AdminFormBuilder />
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('FormBuilder spinner timing and concurrency regressions', () => {
  beforeEach(() => {
    mockSyncMutateAsync.mockReset();
    mockDeleteRuleMutateAsync.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('preserves newer edits made during an in-flight draft save and resolves without a 500 ms hold', async () => {
    vi.useFakeTimers();
    const saveRequest = deferred<{ questions: Question[]; assignments_reset: number }>();
    mockSyncMutateAsync.mockReturnValueOnce(saveRequest.promise);

    renderFormBuilder();

    // Open Alpha Draft Form in the builder
    fireEvent.doubleClick(screen.getByText('Alpha Draft Form'));

    const questionInput = screen.getByDisplayValue('Original Alpha Question') as HTMLInputElement;
    fireEvent.change(questionInput, { target: { value: 'Saved v1 text' } });

    const saveButton = screen.getByRole('button', { name: /save draft/i });
    fireEvent.click(saveButton);
    expect(mockSyncMutateAsync).toHaveBeenCalledTimes(1);

    // User edits the question again before the first save resolves
    fireEvent.change(questionInput, { target: { value: 'Newer v2 text while saving' } });

    await act(async () => {
      saveRequest.resolve({
        questions: [{ ...questionsByForm[1][0], text: 'Saved v1 text' }],
        assignments_reset: 0,
      });
      await Promise.resolve();
    });

    // Newer local edit must not be clobbered by the older save response
    expect(questionInput.value).toBe('Newer v2 text while saving');
    // Inline checkmark appears immediately without blocking interaction
    expect(saveButton).not.toBeDisabled();
    expect(saveButton).toHaveTextContent('Saved');
  });

  it('ignores a late draft save response after switching to a different form', async () => {
    vi.useFakeTimers();
    const saveRequest = deferred<{ questions: Question[]; assignments_reset: number }>();
    mockSyncMutateAsync.mockReturnValueOnce(saveRequest.promise);

    renderFormBuilder();

    fireEvent.doubleClick(screen.getByText('Alpha Draft Form'));
    fireEvent.click(screen.getByRole('button', { name: /save draft/i }));

    // Switch to Beta Draft Form before Alpha's save finishes
    fireEvent.click(screen.getByRole('tab', { name: /all forms/i }));
    fireEvent.doubleClick(screen.getByText('Beta Draft Form'));
    expect(screen.getByDisplayValue('Original Beta Question')).toBeInTheDocument();

    await act(async () => {
      saveRequest.resolve({
        questions: [{ ...questionsByForm[1][0], text: 'Late Alpha Response' }],
        assignments_reset: 0,
      });
      await Promise.resolve();
    });

    // Beta's editor must still show Beta's question and must not show a stale "Saved" state
    expect(screen.getByDisplayValue('Original Beta Question')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Late Alpha Response')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save draft/i })).toHaveTextContent('Save Draft');
  });

  it('isolates per-row spinners when deleting two assignment rules concurrently', async () => {
    const deleteRule1 = deferred<void>();
    const deleteRule2 = deferred<void>();
    mockDeleteRuleMutateAsync
      .mockReturnValueOnce(deleteRule1.promise)
      .mockReturnValueOnce(deleteRule2.promise);

    renderFormBuilder();

    // Open Alpha Draft Form and navigate to Assignments tab
    fireEvent.doubleClick(screen.getByText('Alpha Draft Form'));
    fireEvent.click(screen.getByRole('tab', { name: /assignments/i }));

    const ruleRows = screen.getAllByText(/\[.*\] → \[.*\]/).map((el) => {
      const row = el.closest('div')?.parentElement;
      if (!row) throw new Error('Expected rule row container');
      return row;
    });
    expect(ruleRows).toHaveLength(2);
    const deleteBtn1 = ruleRows[0].querySelector('button')!;
    const deleteBtn2 = ruleRows[1].querySelector('button')!;

    fireEvent.click(deleteBtn1);
    fireEvent.click(deleteBtn2);

    expect(deleteBtn1).toBeDisabled();
    expect(deleteBtn2).toBeDisabled();
    expect(deleteBtn1.querySelector('[data-ipes-spinner="loading"]')).toBeInTheDocument();
    expect(deleteBtn2.querySelector('[data-ipes-spinner="loading"]')).toBeInTheDocument();

    // Resolve first rule delete while second rule delete is still pending
    await act(async () => {
      deleteRule1.resolve();
      await Promise.resolve();
    });

    expect(deleteBtn1).not.toBeDisabled();
    expect(deleteBtn1.querySelector('[data-ipes-spinner]')).toBeNull();
    // Second row must remain loading (never prematurely cleared or flipped to success)
    expect(deleteBtn2).toBeDisabled();
    expect(deleteBtn2.querySelector('[data-ipes-spinner="loading"]')).toBeInTheDocument();
    expect(deleteBtn2.querySelector('[data-ipes-spinner="success"]')).toBeNull();

    await act(async () => {
      deleteRule2.resolve();
      await Promise.resolve();
    });

    expect(deleteBtn2).not.toBeDisabled();
    expect(deleteBtn2.querySelector('[data-ipes-spinner]')).toBeNull();
  });
});
