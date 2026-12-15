// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  initialOrgModalState,
  organizationModalReducer,
} from '@/pages/admin/organizationModalReducer';
import {
  formBuilderModalReducer,
  initialFormBuilderModal,
} from '@/pages/admin/formBuilderReducer';
import {
  evaluationFormReducer,
  initialEvaluationFormState,
} from '@/pages/officer/evaluationFormReducer';
import { resolveOrgPrimaryMembership, type Membership } from '@/hooks/useUsers';
import type { EvaluationForm } from '@/hooks/useEvaluations';

describe('organizationModalReducer', () => {
  it('transitions cleanly across mutually exclusive modal states and resets on CLOSE', () => {
    let state = initialOrgModalState;
    expect(state).toEqual({ kind: 'idle' });

    state = organizationModalReducer(state, { type: 'OPEN_CREATE_POSITION' });
    expect(state).toEqual({ kind: 'createPosition', name: '', rank: '5' });

    state = organizationModalReducer(state, {
      type: 'SET_FIELD',
      field: 'name',
      value: 'Treasurer',
    });
    expect(state).toEqual({ kind: 'createPosition', name: 'Treasurer', rank: '5' });

    // Unknown field on active state is ignored
    const unchanged = organizationModalReducer(state, {
      type: 'SET_FIELD',
      field: 'nonExistent',
      value: 'ignored',
    });
    expect(unchanged).toBe(state);

    // Distinct approve vs reject join request states (no negative-ID sentinel hack)
    state = organizationModalReducer(state, { type: 'OPEN_APPROVE_JOIN_REQUEST', id: 42 });
    expect(state).toEqual({
      kind: 'approveJoinRequest',
      id: 42,
      unitId: '',
      positionId: '',
      role: 'Member',
    });

    state = organizationModalReducer(state, { type: 'OPEN_REJECT_JOIN_REQUEST', id: 42 });
    expect(state).toEqual({ kind: 'rejectJoinRequest', id: 42 });

    state = organizationModalReducer(state, { type: 'CLOSE' });
    expect(state).toEqual({ kind: 'idle' });

    // SET_FIELD while idle is a no-op
    expect(
      organizationModalReducer(state, { type: 'SET_FIELD', field: 'name', value: 'x' })
    ).toBe(state);
  });
});

describe('formBuilderModalReducer', () => {
  const sampleForm = {
    id: 9,
    title: 'Midterm Peer Review',
    description: 'Midterm peer evaluation form',
    organization_id: 1,
    start_date: '2026-01-01',
    end_date: '2026-01-31',
    created_by: 1,
    status: 'Draft',
    is_deleted: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  } satisfies EvaluationForm;

  it('guards create-field edits to the create state and switches modals exclusively', () => {
    let state = initialFormBuilderModal;
    expect(
      formBuilderModalReducer(state, {
        type: 'SET_CREATE_FIELD',
        field: 'title',
        value: 'Ignored',
      })
    ).toBe(state);

    state = formBuilderModalReducer(state, { type: 'OPEN_CREATE' });
    state = formBuilderModalReducer(state, {
      type: 'SET_CREATE_FIELD',
      field: 'title',
      value: 'New Cycle',
    });
    expect(state).toEqual({ kind: 'create', title: 'New Cycle', description: '' });

    state = formBuilderModalReducer(state, { type: 'OPEN_RELEASE', form: sampleForm });
    expect(state).toEqual({ kind: 'release', form: sampleForm });

    state = formBuilderModalReducer(state, { type: 'OPEN_DELETE', form: sampleForm });
    expect(state).toEqual({ kind: 'delete', form: sampleForm });

    state = formBuilderModalReducer(state, { type: 'CLOSE' });
    expect(state).toEqual({ kind: 'idle' });
  });
});

describe('evaluationFormReducer', () => {
  it('hydrates answers, tracks saved text question IDs, and resets section when assignment changes', () => {
    let state = evaluationFormReducer(initialEvaluationFormState, {
      type: 'HYDRATE',
      assignmentId: '10',
      responses: [
        { id: 1, assignment_id: 10, question_id: 100, score_value: 4, text: null },
        { id: 2, assignment_id: 10, question_id: 101, score_value: null, text: 'Great leadership' },
      ],
    });
    expect(state.answers).toEqual({ 100: '4' });
    expect(state.textAnswers).toEqual({ 101: 'Great leadership' });
    expect(state.savedTextQuestionIds).toEqual([101]);
    expect(state.currentSection).toBe(0);

    state = evaluationFormReducer(state, { type: 'SET_SECTION', section: 2 });
    expect(state.currentSection).toBe(2);

    // Clamps negative section indices
    expect(evaluationFormReducer(state, { type: 'SET_SECTION', section: -3 }).currentSection).toBe(0);

    // Re-hydrating the same assignment preserves currentSection
    state = evaluationFormReducer(state, {
      type: 'HYDRATE',
      assignmentId: '10',
      responses: [{ id: 1, assignment_id: 10, question_id: 100, score_value: 5, text: null }],
    });
    expect(state.currentSection).toBe(2);

    // Switching to another assignment resets currentSection to 0
    state = evaluationFormReducer(state, {
      type: 'HYDRATE',
      assignmentId: '11',
      responses: [],
    });
    expect(state.currentSection).toBe(0);
    expect(state.savedTextQuestionIds).toEqual([]);
  });
});

describe('resolveOrgPrimaryMembership', () => {
  const base: Omit<Membership, 'id' | 'organization_id' | 'role' | 'is_active'> = {
    organization_name: 'Org',
    unit_id: 1,
    unit_name: 'Unit',
    position_id: 1,
    position_name: 'Role',
    position_rank: 1,
  };

  it('prefers an active Admin membership in the active organization and skips inactive rows', () => {
    const memberships: Membership[] = [
      { ...base, id: 1, organization_id: 1, role: 'Member', is_active: true },
      { ...base, id: 2, organization_id: 1, role: 'Admin', is_active: false },
      { ...base, id: 3, organization_id: 1, role: 'Admin', is_active: true },
      { ...base, id: 4, organization_id: 2, role: 'Member', is_active: true },
    ];

    expect(resolveOrgPrimaryMembership(memberships, 1)?.id).toBe(3);
    expect(resolveOrgPrimaryMembership(memberships, 2)?.id).toBe(4);
    expect(resolveOrgPrimaryMembership(memberships, 99)).toBeNull();
    expect(resolveOrgPrimaryMembership(memberships, null)).toBeNull();
  });
});
