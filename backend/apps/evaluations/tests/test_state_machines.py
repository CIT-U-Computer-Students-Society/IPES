"""Tests for explicit EvaluationForm & EvaluationAssignment state machines."""

from datetime import date

from django.db import IntegrityError, transaction
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.evaluations.lifecycle import cancel_member_assignments
from apps.evaluations.models import (
    AssignmentRule,
    EvaluationAssignment,
    EvaluationForm,
    Question,
    Response,
)
from apps.evaluations.services import generate_rule_assignments
from apps.evaluations.views.analytics import compute_form_analytics
from apps.organizations.models import (
    Membership,
    OrganizationUnit,
    PositionType,
    UnitType,
)
from .fixtures import EvaluationFixtures


class EvaluationStateMachineTests(EvaluationFixtures, APITestCase):
    def setUp(self):
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))

    def _create_draft_form(self, with_question=True):
        form = EvaluationForm.objects.create(
            organization_id=self.org,
            title='FSM Form',
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            created_by=self.admin,
            status=EvaluationForm.Status.DRAFT,
        )
        if with_question:
            Question.objects.create(
                form_id=form,
                text='Initial question',
                input_type='rating',
                order=1,
                weight=1.0,
                min_value=1,
                max_value=5,
            )
        return form

    def test_post_forms_always_starts_in_draft_status(self):
        resp = self.client.post(
            reverse('forms-list'),
            {
                'organization_id': self.org.pk,
                'title': 'Always Draft',
                'start_date': '2026-01-01',
                'end_date': '2026-12-31',
                'status': 'Released',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data['status'], EvaluationForm.Status.DRAFT)
        self.assertFalse(resp.data['is_deleted'])

    def test_strict_form_transition_matrix(self):
        form = self._create_draft_form(with_question=True)

        # Draft -> Released directly is forbidden
        rel_draft = self.client.post(
            reverse('forms-release-results', args=[form.pk])
        )
        self.assertEqual(rel_draft.status_code, status.HTTP_400_BAD_REQUEST)

        # Draft -> Draft deactivate is forbidden
        deact_draft = self.client.post(
            reverse('forms-deactivate', args=[form.pk])
        )
        self.assertEqual(deact_draft.status_code, status.HTTP_400_BAD_REQUEST)

        # Draft -> Active succeeds
        act = self.client.post(reverse('forms-activate', args=[form.pk]))
        self.assertEqual(act.status_code, status.HTTP_200_OK)
        self.assertEqual(act.data['status'], EvaluationForm.Status.ACTIVE)

        # Active -> Draft succeeds
        deact = self.client.post(reverse('forms-deactivate', args=[form.pk]))
        self.assertEqual(deact.status_code, status.HTTP_200_OK)
        self.assertEqual(deact.data['status'], EvaluationForm.Status.DRAFT)

        # Draft -> Active -> Released succeeds
        self.assertEqual(
            self.client.post(reverse('forms-activate', args=[form.pk])).status_code,
            status.HTTP_200_OK,
        )
        rel = self.client.post(reverse('forms-release-results', args=[form.pk]))
        self.assertEqual(rel.status_code, status.HTTP_200_OK)
        self.assertEqual(rel.data['status'], EvaluationForm.Status.RELEASED)

        # Released -> Active / Draft / Released are all forbidden
        for route in ('forms-activate', 'forms-deactivate', 'forms-release-results'):
            with self.subTest(route=route):
                resp = self.client.post(reverse(route, args=[form.pk]))
                self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_released_form_locks_metadata_questions_and_assignment_rules(self):
        form = self._create_draft_form(with_question=True)
        rule = AssignmentRule.objects.create(form_id=form, exclude_self=True)
        self.assertEqual(
            self.client.post(reverse('forms-activate', args=[form.pk])).status_code,
            200,
        )
        self.assertEqual(
            self.client.post(reverse('forms-release-results', args=[form.pk])).status_code,
            200,
        )

        # Metadata update rejected
        patch_meta = self.client.patch(
            reverse('forms-detail', args=[form.pk]),
            {'title': 'Mutated After Release'},
            format='json',
        )
        self.assertEqual(patch_meta.status_code, status.HTTP_400_BAD_REQUEST)

        # AssignmentRule create & delete rejected
        create_rule = self.client.post(
            reverse('assignment-rules-list'),
            {'form_id': form.pk, 'exclude_self': False},
            format='json',
        )
        self.assertEqual(create_rule.status_code, status.HTTP_400_BAD_REQUEST)
        delete_rule = self.client.delete(
            reverse('assignment-rules-detail', args=[rule.pk])
        )
        self.assertEqual(delete_rule.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(AssignmentRule.objects.filter(pk=rule.pk).exists())

        # sync-questions rejected
        sync_resp = self.client.put(
            reverse('forms-sync-questions', args=[form.pk]),
            {'questions': [{'text': 'New', 'input_type': 'rating', 'order': 1}]},
            format='json',
        )
        self.assertEqual(sync_resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_soft_delete_demotes_active_and_preserves_released(self):
        active_form = self._create_draft_form(with_question=True)
        self.client.post(reverse('forms-activate', args=[active_form.pk]))
        self.assertEqual(
            self.client.delete(reverse('forms-detail', args=[active_form.pk])).status_code,
            status.HTTP_204_NO_CONTENT,
        )
        active_form.refresh_from_db()
        self.assertTrue(active_form.is_deleted)
        self.assertEqual(active_form.status, EvaluationForm.Status.DRAFT)

        released_form = self._create_draft_form(with_question=True)
        self.client.post(reverse('forms-activate', args=[released_form.pk]))
        self.client.post(reverse('forms-release-results', args=[released_form.pk]))
        self.assertEqual(
            self.client.delete(reverse('forms-detail', args=[released_form.pk])).status_code,
            status.HTTP_204_NO_CONTENT,
        )
        released_form.refresh_from_db()
        self.assertTrue(released_form.is_deleted)
        self.assertEqual(released_form.status, EvaluationForm.Status.RELEASED)

    def test_db_constraints_block_illegal_form_and_assignment_states(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            EvaluationForm.objects.filter(pk=self.form.pk).update(
                is_deleted=True,
                status=EvaluationForm.Status.ACTIVE,
            )
        with self.assertRaises(IntegrityError), transaction.atomic():
            EvaluationAssignment.objects.filter(pk=self.assignment.pk).update(
                status=EvaluationAssignment.Status.COMPLETED,
                submitted_at=None,
            )

    def test_sync_questions_atomic_create_update_delete_and_single_reset(self):
        q2 = Question.objects.create(
            form_id=self.form,
            text='Second question',
            input_type='text',
            order=2,
            is_required=False,
        )
        Response.objects.create(
            assignment_id=self.assignment,
            question_id=q2,
            text='old answer',
        )
        EvaluationAssignment.objects.filter(pk=self.assignment.pk).update(
            status=EvaluationAssignment.Status.COMPLETED,
            submitted_at=timezone.now(),
            total_score=4.0,
        )

        # Pure reorder with stringified matching numbers does NOT reset Completed
        reorder_resp = self.client.put(
            reverse('forms-sync-questions', args=[self.form.pk]),
            {
                'questions': [
                    {
                        'id': q2.pk,
                        'text': 'Second question',
                        'input_type': 'text',
                        'order': 1,
                        'weight': None,
                        'is_required': False,
                    },
                    {
                        'id': self.question.pk,
                        'text': 'Rating',
                        'input_type': 'rating',
                        'order': 2,
                        'weight': '1.0',
                        'is_required': True,
                        'min_value': 1,
                        'max_value': 5,
                    },
                ],
            },
            format='json',
        )
        self.assertEqual(reorder_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(reorder_resp.data['assignments_reset'], 0)
        self.assignment.refresh_from_db()
        self.assertEqual(self.assignment.status, EvaluationAssignment.Status.COMPLETED)

        # Updating q1, deleting q2, adding q3 resets Completed once
        sync_resp = self.client.put(
            reverse('forms-sync-questions', args=[self.form.pk]),
            {
                'questions': [
                    {
                        'id': self.question.pk,
                        'text': 'Updated Rating',
                        'input_type': 'rating',
                        'order': 1,
                        'weight': 2.0,
                        'is_required': True,
                        'min_value': 1,
                        'max_value': 5,
                    },
                    {
                        'text': 'Brand New Question',
                        'input_type': 'textarea',
                        'order': 2,
                        'is_required': False,
                    },
                ],
            },
            format='json',
        )
        self.assertEqual(sync_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(sync_resp.data['assignments_reset'], 1)
        self.assertEqual(len(sync_resp.data['questions']), 2)
        self.assertFalse(Question.objects.filter(pk=q2.pk).exists())
        self.assertFalse(Response.objects.filter(question_id=q2.pk).exists())
        self.assignment.refresh_from_db()
        self.assertEqual(self.assignment.status, EvaluationAssignment.Status.IN_PROGRESS)
        self.assertIsNone(self.assignment.submitted_at)
        self.assertIsNone(self.assignment.total_score)

    def test_sync_questions_blocks_empty_active_form_and_rolls_back_on_error(self):
        # Empty sync on Active form is blocked
        empty_resp = self.client.put(
            reverse('forms-sync-questions', args=[self.form.pk]),
            {'questions': []},
            format='json',
        )
        self.assertEqual(empty_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.form.questions.count(), 1)

        # Invalid foreign question id rolls back atomically
        bad_resp = self.client.put(
            reverse('forms-sync-questions', args=[self.form.pk]),
            {
                'questions': [
                    {
                        'id': self.question.pk,
                        'text': 'Should Roll Back',
                        'input_type': 'rating',
                        'order': 1,
                    },
                    {
                        'id': self.foreign_question.pk,
                        'text': 'Foreign',
                        'input_type': 'rating',
                        'order': 2,
                    },
                ],
            },
            format='json',
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.question.refresh_from_db()
        self.assertEqual(self.question.text, 'Rating')

    def test_cancelled_assignments_excluded_from_queues_and_reactivated_on_rejoin(self):
        unit_type = UnitType.objects.create(organization_id=self.org, name='Dept')
        unit = OrganizationUnit.objects.create(
            organization_id=self.org, type_id=unit_type, name='Eng'
        )
        pos = PositionType.objects.create(
            organization_id=self.org, name='Dev', rank=1
        )
        Membership.objects.create(
            user_id=self.evaluator,
            unit_id=unit,
            position_id=pos,
            date_start=date(2026, 1, 1),
        )
        Membership.objects.create(
            user_id=self.evaluatee,
            unit_id=unit,
            position_id=pos,
            date_start=date(2026, 1, 1),
        )
        rule = AssignmentRule.objects.create(form_id=self.form, exclude_self=True)

        # Completed assignment alongside pending assignment
        completed = EvaluationAssignment.objects.create(
            form_id=self.form,
            evaluator_id=self.evaluatee,
            evaluatee_id=self.evaluator,
            status=EvaluationAssignment.Status.COMPLETED,
            submitted_at=timezone.now(),
            total_score=5.0,
        )

        cancelled = cancel_member_assignments([self.evaluator.pk], org_id=self.org.pk)
        self.assertEqual(cancelled, 1)
        self.assignment.refresh_from_db()
        completed.refresh_from_db()
        self.assertEqual(self.assignment.status, EvaluationAssignment.Status.CANCELLED)
        self.assertEqual(completed.status, EvaluationAssignment.Status.COMPLETED)

        # Analytics excludes Cancelled from denominator -> 1/1 = 100%
        summary = compute_form_analytics(self.form)
        self.assertEqual(summary['total_evaluations'], 1)
        self.assertEqual(summary['participation_rate'], 100.0)

        # Evaluator cannot submit a Cancelled assignment, and my_pending omits it
        self.client.force_authenticate(self.evaluator)
        self.assertEqual(
            self.client.get(reverse('assignments-my-pending')).data,
            [],
        )
        submit_cancelled = self.client.post(
            reverse('assignments-submit', args=[self.assignment.pk]),
            {'responses': [{'question_id': self.question.pk, 'score_value': 4}]},
            format='json',
        )
        self.assertEqual(submit_cancelled.status_code, status.HTTP_400_BAD_REQUEST)

        # Re-running rule generation reactivates Cancelled -> Pending cleanly
        reactivated = generate_rule_assignments(rule, self.form)
        self.assertEqual(reactivated, 1)
        self.assignment.refresh_from_db()
        self.assertEqual(self.assignment.status, EvaluationAssignment.Status.PENDING)
