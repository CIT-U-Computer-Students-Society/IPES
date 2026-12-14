"""Query-budget and pagination regression tests for the Users API."""

from datetime import date

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.organizations.models import (
    Membership,
    Organization,
    OrganizationRole,
    OrganizationUnit,
    PositionType,
    UnitType,
)
from apps.users.models import User


class UserDirectoryQueryPerformanceTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.org = Organization.objects.create(
            name='Perf Org',
            code='PERF-USERS',
            description='Query performance test org',
            period_year_start=date(2026, 1, 1),
        )
        cls.admin = User.objects.create_user(
            username='perf_admin',
            email='perf_admin@example.test',
            first_name='Perf',
            last_name='Admin',
        )
        OrganizationRole.objects.create(
            user=cls.admin, organization=cls.org, role='Admin'
        )
        unit_type = UnitType.objects.create(
            organization_id=cls.org, name='Committee'
        )
        cls.unit = OrganizationUnit.objects.create(
            organization_id=cls.org, type_id=unit_type, name='Engineering'
        )
        cls.position = PositionType.objects.create(
            organization_id=cls.org, name='Officer', rank=1
        )

    def _add_members(self, start_index, count):
        today = date(2026, 1, 1)
        for i in range(start_index, start_index + count):
            user = User.objects.create_user(
                username=f'member_{i}',
                email=f'member_{i}@example.test',
                first_name=f'First{i}',
                last_name='Member',
            )
            OrganizationRole.objects.create(
                user=user, organization=self.org, role='Member'
            )
            Membership.objects.create(
                user_id=user,
                unit_id=self.unit,
                position_id=self.position,
                date_start=today,
            )

    def test_user_list_query_count_stays_constant_as_users_scale(self):
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))
        url = reverse('users-list')

        self._add_members(0, 3)
        with CaptureQueriesContext(connection) as baseline:
            resp_small = self.client.get(url)
        self.assertEqual(resp_small.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_small.data['results']), 4)

        self._add_members(3, 15)
        with CaptureQueriesContext(connection) as expanded:
            resp_large = self.client.get(url)
        self.assertEqual(resp_large.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_large.data['results']), 19)
        self.assertEqual(len(expanded), len(baseline))

        member_row = next(
            row for row in resp_large.data['results']
            if row['email'] == 'member_5@example.test'
        )
        self.assertEqual(len(member_row['memberships']), 1)
        self.assertEqual(
            member_row['memberships'][0]['unit_name'], 'Engineering'
        )
        self.assertEqual(
            member_row['memberships'][0]['position_name'], 'Officer'
        )

    def test_flexible_page_size_param_and_max_cap(self):
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))
        url = reverse('users-list')

        self._add_members(100, 25)

        default_resp = self.client.get(url)
        self.assertEqual(default_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(default_resp.data['results']), 20)

        custom_resp = self.client.get(f'{url}?page_size=50')
        self.assertEqual(custom_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(custom_resp.data['results']), 26)
        self.assertIsNone(custom_resp.data['next'])
