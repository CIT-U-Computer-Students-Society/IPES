"""Lifecycle hardening tests for Organizations, JoinRequests, Memberships & Users."""

from datetime import date, timedelta

from django.core.exceptions import ValidationError as ModelValidationError
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.evaluations.models import (
    EvaluationAssignment,
    EvaluationForm,
    Question,
)
from apps.organizations.models import (
    JoinRequest,
    Membership,
    Organization,
    OrganizationRole,
    OrganizationUnit,
    PositionType,
    UnitType,
)
from apps.users.models import User
from apps.users.permissions import IsAdmin


class OrganizationAndUserLifecycleHardeningTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.password = 'StrongP@ssw0rd!123'
        cls.org = Organization.objects.create(
            name='Hardening Org',
            code='HARDORG',
            description='Test',
            period_year_start=date(2026, 1, 1),
            is_active=True,
        )
        cls.admin = User.objects.create_user(
            username='h_admin',
            email='h_admin@example.test',
            password=cls.password,
        )
        cls.superuser = User.objects.create_superuser(
            username='h_super',
            email='h_super@example.test',
            password=cls.password,
        )
        cls.member = User.objects.create_user(
            username='h_member',
            email='h_member@example.test',
            password=cls.password,
        )
        cls.peer = User.objects.create_user(
            username='h_peer',
            email='h_peer@example.test',
            password=cls.password,
        )
        OrganizationRole.objects.create(
            user=cls.admin, organization=cls.org, role='Admin', is_active=True
        )
        OrganizationRole.objects.create(
            user=cls.member, organization=cls.org, role='Member', is_active=True
        )
        OrganizationRole.objects.create(
            user=cls.peer, organization=cls.org, role='Member', is_active=True
        )
        cls.unit_type = UnitType.objects.create(
            organization_id=cls.org, name='Committee'
        )
        cls.unit_a = OrganizationUnit.objects.create(
            organization_id=cls.org, type_id=cls.unit_type, name='Unit A'
        )
        cls.unit_b = OrganizationUnit.objects.create(
            organization_id=cls.org, type_id=cls.unit_type, name='Unit B'
        )
        cls.pos = PositionType.objects.create(
            organization_id=cls.org, name='Officer', rank=2
        )
        cls.form = EvaluationForm.objects.create(
            organization_id=cls.org,
            title='Active Eval',
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            status=EvaluationForm.Status.ACTIVE,
        )
        Question.objects.create(
            form_id=cls.form, text='Score', input_type='rating', order=1, weight=1
        )

    def setUp(self):
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))

    def test_join_request_approve_with_multiple_inactive_memberships_preserves_history(self):
        # User previously held TWO inactive memberships in Unit A and Unit B
        m_a = Membership.objects.create(
            user_id=self.member,
            unit_id=self.unit_a,
            position_id=self.pos,
            date_start=date(2026, 1, 1),
            date_end=date(2026, 2, 1),
            is_active=False,
        )
        m_b = Membership.objects.create(
            user_id=self.member,
            unit_id=self.unit_b,
            position_id=self.pos,
            date_start=date(2026, 2, 2),
            date_end=date(2026, 3, 1),
            is_active=False,
        )
        OrganizationRole.objects.filter(
            user=self.member, organization=self.org
        ).update(is_active=False)
        jr = JoinRequest.objects.create(
            user=self.member, organization=self.org, status='Pending'
        )

        # Approving into Unit A must reactivate m_a (not overwrite m_b & hit IntegrityError)
        resp = self.client.post(
            reverse('join-requests-approve', args=[jr.pk]),
            {
                'unit_id': self.unit_a.pk,
                'position_id': self.pos.pk,
                'role': 'Member',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        m_a.refresh_from_db()
        m_b.refresh_from_db()
        self.assertTrue(m_a.is_active)
        self.assertFalse(m_b.is_active)
        self.assertEqual(m_b.unit_id_id, self.unit_b.pk)

    def test_delete_organization_cascades_roles_cancels_incomplete_and_checks_admin_first(self):
        # Future-dated membership tests Greatest(date_start, today) clamping
        future = timezone.now().date() + timedelta(days=10)
        Membership.objects.create(
            user_id=self.member,
            unit_id=self.unit_a,
            position_id=self.pos,
            date_start=future,
            is_active=True,
        )
        pending = EvaluationAssignment.objects.create(
            form_id=self.form,
            evaluator_id=self.member,
            evaluatee_id=self.peer,
            status='Pending',
        )
        completed = EvaluationAssignment.objects.create(
            form_id=self.form,
            evaluator_id=self.peer,
            evaluatee_id=self.member,
            status='Completed',
            submitted_at=timezone.now(),
            total_score=5.0,
        )

        # Non-admin gets 403 even with wrong code (does not probe org code)
        self.client.force_authenticate(self.member)
        non_admin_resp = self.client.post(
            reverse('organizations-delete-organization', args=[self.org.pk]),
            {'code': 'WRONGCODE', 'password': 'wrong'},
            format='json',
        )
        self.assertEqual(non_admin_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Admin deletes org cleanly
        self.client.force_authenticate(self.admin)
        del_resp = self.client.post(
            reverse('organizations-delete-organization', args=[self.org.pk]),
            {'code': self.org.code, 'password': self.password},
            format='json',
        )
        self.assertEqual(del_resp.status_code, status.HTTP_200_OK)

        # OrganizationRole rows are deactivated and IsAdmin is revoked
        self.assertFalse(
            OrganizationRole.objects.filter(
                organization=self.org, is_active=True
            ).exists()
        )
        fake_request = type('Req', (), {'user': self.admin})()
        self.assertFalse(IsAdmin().has_permission(fake_request, None))

        # Pending assignment cancelled; Completed preserved
        pending.refresh_from_db()
        completed.refresh_from_db()
        self.assertEqual(pending.status, EvaluationAssignment.Status.CANCELLED)
        self.assertEqual(completed.status, EvaluationAssignment.Status.COMPLETED)

    def test_remove_member_and_set_member_role_hardening(self):
        pending = EvaluationAssignment.objects.create(
            form_id=self.form,
            evaluator_id=self.member,
            evaluatee_id=self.peer,
            status='Pending',
        )
        completed = EvaluationAssignment.objects.create(
            form_id=self.form,
            evaluator_id=self.peer,
            evaluatee_id=self.member,
            status='Completed',
            submitted_at=timezone.now(),
            total_score=4.5,
        )

        # Removing nonexistent user returns 404
        missing_resp = self.client.post(
            reverse('organizations-remove-member', args=[self.org.pk]),
            {'user_id': 999999},
            format='json',
        )
        self.assertEqual(missing_resp.status_code, status.HTTP_404_NOT_FOUND)

        # Removing active member cancels Pending, keeps Completed
        rem_resp = self.client.post(
            reverse('organizations-remove-member', args=[self.org.pk]),
            {'user_id': self.member.pk},
            format='json',
        )
        self.assertEqual(rem_resp.status_code, status.HTTP_200_OK)
        pending.refresh_from_db()
        completed.refresh_from_db()
        self.assertEqual(pending.status, EvaluationAssignment.Status.CANCELLED)
        self.assertEqual(completed.status, EvaluationAssignment.Status.COMPLETED)

        # Mutating role of inactive/removed member returns 404
        role_resp = self.client.post(
            reverse('organizations-set-member-role', args=[self.org.pk]),
            {'user_id': self.member.pk, 'role': 'Admin'},
            format='json',
        )
        self.assertEqual(role_resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_membership_patch_inactive_collision_returns_400_and_delete_cancels(self):
        Membership.objects.create(
            user_id=self.member,
            unit_id=self.unit_a,
            position_id=self.pos,
            date_start=date(2026, 1, 1),
            date_end=date(2026, 2, 1),
            is_active=False,
        )
        active_m = Membership.objects.create(
            user_id=self.member,
            unit_id=self.unit_b,
            position_id=self.pos,
            date_start=date(2026, 2, 2),
            is_active=True,
        )
        pending = EvaluationAssignment.objects.create(
            form_id=self.form,
            evaluator_id=self.member,
            evaluatee_id=self.peer,
            status='Pending',
        )

        # PATCH colliding with inactive row returns 400 (not IntegrityError)
        patch_resp = self.client.patch(
            reverse('memberships-detail', args=[active_m.pk]),
            {'unit_id': self.unit_a.pk},
            format='json',
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # DELETE deactivates and cancels pending assignments; repeated DELETE is idempotent
        del1 = self.client.delete(reverse('memberships-detail', args=[active_m.pk]))
        self.assertEqual(del1.status_code, status.HTTP_204_NO_CONTENT)
        pending.refresh_from_db()
        self.assertEqual(pending.status, EvaluationAssignment.Status.CANCELLED)
        del2 = self.client.delete(reverse('memberships-detail', args=[active_m.pk]))
        self.assertEqual(del2.status_code, status.HTTP_204_NO_CONTENT)

    def test_active_unit_rejects_inactive_unit_type(self):
        inactive_type = UnitType.objects.create(
            organization_id=self.org, name='Retired', is_active=False
        )
        with self.assertRaises(ModelValidationError):
            OrganizationUnit.objects.create(
                organization_id=self.org,
                type_id=inactive_type,
                name='Bad Unit',
                is_active=True,
            )

    def test_user_soft_delete_cascades_roles_memberships_and_assignments(self):
        OrganizationRole.objects.create(
            user=self.superuser, organization=self.org, role='Admin', is_active=True
        )
        mem = Membership.objects.create(
            user_id=self.member,
            unit_id=self.unit_a,
            position_id=self.pos,
            date_start=date(2026, 1, 1),
            is_active=True,
        )
        pending = EvaluationAssignment.objects.create(
            form_id=self.form,
            evaluator_id=self.member,
            evaluatee_id=self.peer,
            status='Pending',
        )

        self.client.force_authenticate(self.superuser)
        # Self-deactivation blocked
        self_del = self.client.delete(
            reverse('users-detail', args=[self.superuser.pk])
        )
        self.assertEqual(self_del.status_code, status.HTTP_400_BAD_REQUEST)

        # Deactivating member cascades cleanly
        resp = self.client.delete(reverse('users-detail', args=[self.member.pk]))
        self.assertEqual(resp.status_code, status.HTTP_204_NO_CONTENT)
        self.member.refresh_from_db()
        mem.refresh_from_db()
        pending.refresh_from_db()
        self.assertFalse(self.member.is_active)
        self.assertFalse(mem.is_active)
        self.assertFalse(
            OrganizationRole.objects.filter(
                user=self.member, is_active=True
            ).exists()
        )
        self.assertEqual(pending.status, EvaluationAssignment.Status.CANCELLED)

    def test_organization_serializer_handles_multipart_omission_and_blocks_deactivation(self):
        # Default multipart POST omitting is_active must create an active org
        create_resp = self.client.post(
            reverse('organizations-list'),
            {
                'name': 'Multipart Org',
                'code': 'MULTI123',
                'description': 'Created via multipart form',
                'period_year_start': '2026-01-01',
            },
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        self.assertTrue(create_resp.data['is_active'])

        # Explicit is_active=False PATCH is still rejected
        patch_resp = self.client.patch(
            reverse('organizations-detail', args=[self.org.pk]),
            {'is_active': False},
            format='json',
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_400_BAD_REQUEST)
