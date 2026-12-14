"""Query-budget and date-bound regression tests for the Audit API."""

from datetime import date, timedelta

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.audit.models import AuditLog
from apps.organizations.models import Organization, OrganizationRole
from apps.users.models import User


class AuditQueryPerformanceTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.org = Organization.objects.create(
            name='Audit Perf Org',
            code='AUDIT-PERF',
            description='Audit query performance test org',
            period_year_start=date(2026, 1, 1),
        )
        cls.admin = User.objects.create_user(
            username='audit_perf_admin',
            email='audit_perf_admin@example.test',
            first_name='Audit',
            last_name='Admin',
        )
        OrganizationRole.objects.create(
            user=cls.admin, organization=cls.org, role='Admin'
        )
        cls.actors = [
            User.objects.create_user(
                username=f'audit_actor_{i}',
                email=f'audit_actor_{i}@example.test',
                first_name=f'Actor{i}',
                last_name='User',
            )
            for i in range(12)
        ]

    def _seed_logs(self, count):
        AuditLog.objects.bulk_create([
            AuditLog(
                user_id=self.actors[i % len(self.actors)],
                organization_id=self.org,
                action=f'user.login (seq={i})',
                ip_address='127.0.0.1',
            )
            for i in range(count)
        ])

    def test_list_recent_and_export_csv_query_counts_are_constant(self):
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))

        self._seed_logs(3)
        with CaptureQueriesContext(connection) as list_small:
            self.assertEqual(
                self.client.get(reverse('audit-list')).status_code,
                status.HTTP_200_OK,
            )
        with CaptureQueriesContext(connection) as recent_small:
            self.assertEqual(
                self.client.get(reverse('audit-recent')).status_code,
                status.HTTP_200_OK,
            )
        with CaptureQueriesContext(connection) as csv_small:
            self.assertEqual(
                self.client.get(reverse('audit-export-csv')).status_code,
                status.HTTP_200_OK,
            )

        self._seed_logs(35)
        with CaptureQueriesContext(connection) as list_large:
            resp_list = self.client.get(reverse('audit-list'))
        with CaptureQueriesContext(connection) as recent_large:
            resp_recent = self.client.get(reverse('audit-recent'))
        with CaptureQueriesContext(connection) as csv_large:
            resp_csv = self.client.get(reverse('audit-export-csv'))

        self.assertEqual(resp_list.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_recent.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_csv.status_code, status.HTTP_200_OK)

        self.assertEqual(len(list_large), len(list_small))
        self.assertEqual(len(recent_large), len(recent_small))
        self.assertEqual(len(csv_large), len(csv_small))

    def test_recent_respects_limit_and_today_uses_day_bounds(self):
        self.client.force_authenticate(self.admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))

        self._seed_logs(10)
        old_log = AuditLog.objects.create(
            user_id=self.admin,
            organization_id=self.org,
            action='user.login (yesterday)',
            ip_address='127.0.0.1',
        )
        AuditLog.objects.filter(pk=old_log.pk).update(
            datetime=timezone.now() - timedelta(days=2)
        )

        recent_limited = self.client.get(f"{reverse('audit-recent')}?limit=5")
        self.assertEqual(recent_limited.status_code, status.HTTP_200_OK)
        self.assertEqual(len(recent_limited.data), 5)

        today_resp = self.client.get(reverse('audit-today'))
        self.assertEqual(today_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(today_resp.data), 10)

        stats_resp = self.client.get(reverse('audit-stats'))
        self.assertEqual(stats_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(stats_resp.data['total'], 11)
        self.assertEqual(stats_resp.data['today'], 10)
        self.assertEqual(stats_resp.data['logins'], 11)
        self.assertEqual(stats_resp.data['updates'], 0)
        self.assertEqual(stats_resp.data['creations'], 0)
        self.assertGreaterEqual(stats_resp.data['active_users'], 1)
