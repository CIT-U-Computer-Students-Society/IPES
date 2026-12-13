"""Lifecycle hardening tests for Accomplishment verification & scoping."""

from datetime import date

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.organizations.models import Organization, OrganizationRole
from apps.portfolio.models import Accomplishment
from apps.portfolio.serializers import AccomplishmentUpdateSerializer
from apps.users.models import User


class AccomplishmentLifecycleHardeningTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.org = Organization.objects.create(
            name='Active Org',
            code='ACTPORT',
            period_year_start=date(2026, 1, 1),
            is_active=True,
        )
        cls.other_org = Organization.objects.create(
            name='Other Org',
            code='OTHPORT',
            period_year_start=date(2026, 1, 1),
            is_active=True,
        )
        cls.inactive_org = Organization.objects.create(
            name='Inactive Org',
            code='INAPORT',
            period_year_start=date(2026, 1, 1),
            is_active=False,
        )
        cls.admin = User.objects.create_user(
            username='port_admin',
            email='port_admin@example.test',
            password='pw'
        )
        cls.member = User.objects.create_user(
            username='port_member',
            email='port_member@example.test',
            password='pw'
        )
        cls.other_user = User.objects.create_user(
            username='port_other',
            email='port_other@example.test',
            password='pw'
        )
        OrganizationRole.objects.create(
            user=cls.admin, organization=cls.org, role='Admin', is_active=True
        )
        OrganizationRole.objects.create(
            user=cls.member,
            organization=cls.org,
            role='Member',
            is_active=True
        )
        OrganizationRole.objects.create(
            user=cls.admin,
            organization=cls.inactive_org,
            role='Admin',
            is_active=True
        )
        OrganizationRole.objects.create(
            user=cls.other_user,
            organization=cls.other_org,
            role='Member',
            is_active=True
        )

    def _make_acc(
        self, user, org, acc_status='Pending', comments=None, verified_by=None
    ):
        return Accomplishment.objects.create(
            user_id=user,
            organization_id=org,
            title='Item',
            description='Details',
            type='project',
            date_completed=timezone.now(),
            status=acc_status,
            comments=comments,
            verified_by=verified_by,
        )

    def test_admin_cannot_self_verify_or_self_reject(self):
        own_acc = self._make_acc(self.admin, self.org)
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))
        url = reverse('accomplishments-verify', args=[own_acc.pk])

        for payload in (
            {'status': 'Verified'},
            {'status': 'Rejected', 'comments': 'Self reject'},
        ):
            with self.subTest(payload=payload):
                resp = self.client.post(url, payload, format='json')
                self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)
        own_acc.refresh_from_db()
        self.assertEqual(own_acc.status, 'Pending')

    def test_rejection_requires_non_empty_comments(self):
        acc = self._make_acc(self.member, self.org)
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))
        url = reverse('accomplishments-verify', args=[acc.pk])

        for payload in (
            {'status': 'Rejected'},
            {'status': 'Rejected', 'comments': ''},
            {'status': 'Rejected', 'comments': '   \n\t  '},
        ):
            with self.subTest(payload=payload):
                resp = self.client.post(url, payload, format='json')
                self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn('comments', resp.data)
        acc.refresh_from_db()
        self.assertEqual(acc.status, 'Pending')

    def test_deactivated_org_admin_cannot_verify(self):
        acc = self._make_acc(self.member, self.inactive_org)
        self.client.force_authenticate(self.admin)
        self.client.credentials(
            HTTP_X_ORGANIZATION_ID=str(self.inactive_org.pk)
        )
        url = reverse('accomplishments-verify', args=[acc.pk])

        resp = self.client.post(url, {'status': 'Verified'}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_verify_accepts_body_org_selector_for_member_accomplishment(self):
        acc = self._make_acc(self.member, self.org)
        self.client.force_authenticate(self.admin)
        self.client.credentials()  # No header; pass organization_id in body
        url = reverse('accomplishments-verify', args=[acc.pk])

        resp = self.client.post(
            url,
            {'status': 'Verified', 'organization_id': self.org.pk},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        acc.refresh_from_db()
        self.assertEqual(acc.status, 'Verified')

    def test_update_hides_cross_org_pk_and_handles_invalid_pk(self):
        foreign_acc = self._make_acc(self.other_user, self.other_org)
        self.client.force_authenticate(self.member)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))

        cross_resp = self.client.patch(
            reverse('accomplishments-detail', args=[foreign_acc.pk]),
            {'title': 'Hijack'},
            format='json',
        )
        self.assertEqual(cross_resp.status_code, status.HTTP_404_NOT_FOUND)

        bad_resp = self.client.patch(
            reverse('accomplishments-detail', args=['not-an-int']),
            {'title': 'Bad'},
            format='json',
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_serializer_update_resets_rejected_to_pending_directly(self):
        acc = self._make_acc(
            self.member,
            self.org,
            acc_status='Rejected',
            comments='Needs proof',
            verified_by=self.admin,
        )
        serializer = AccomplishmentUpdateSerializer(
            acc, data={'title': 'Revised Item'}, partial=True
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        updated = serializer.save()
        self.assertEqual(updated.status, 'Pending')
        self.assertIsNone(updated.verified_by)
        self.assertIsNone(updated.comments)
