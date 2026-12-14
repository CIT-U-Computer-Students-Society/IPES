"""Query-budget regression tests for portfolio endpoints."""

from datetime import date

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.organizations.models import Organization, OrganizationRole
from apps.portfolio.models import Accomplishment
from apps.users.models import User


class PortfolioQueryPerformanceTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.org = Organization.objects.create(
            name='Portfolio Perf Org',
            code='PORT-PERF',
            description='Portfolio query test org',
            period_year_start=date(2026, 1, 1),
        )
        cls.evaluator = User.objects.create_user(
            username='port_eval', email='port_eval@example.test'
        )
        cls.evaluatee = User.objects.create_user(
            username='port_ee', email='port_ee@example.test',
            first_name='Eval', last_name='Uatee',
        )
        OrganizationRole.objects.create(
            user=cls.evaluator, organization=cls.org, role='Member'
        )
        OrganizationRole.objects.create(
            user=cls.evaluatee, organization=cls.org, role='Member'
        )

    def test_evaluatee_profile_query_count_is_constant(self):
        self.client.force_authenticate(self.evaluator)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))
        url = (
            f"{reverse('accomplishments-evaluatee-profile')}"
            f"?user_id={self.evaluatee.pk}&organization_id={self.org.pk}"
        )

        Accomplishment.objects.create(
            user_id=self.evaluatee,
            organization_id=self.org,
            title='First',
            description='Desc',
            type='project',
            date_completed=timezone.now(),
            status='Verified',
        )
        with CaptureQueriesContext(connection) as baseline:
            resp_small = self.client.get(url)
        self.assertEqual(resp_small.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_small.data['accomplishments']), 1)

        Accomplishment.objects.bulk_create([
            Accomplishment(
                user_id=self.evaluatee,
                organization_id=self.org,
                title=f'Extra {i}',
                description='Desc',
                type='project',
                date_completed=timezone.now(),
                status='Verified',
            )
            for i in range(15)
        ])
        with CaptureQueriesContext(connection) as expanded:
            resp_large = self.client.get(url)
        self.assertEqual(resp_large.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_large.data['accomplishments']), 16)
        self.assertEqual(len(expanded), len(baseline))

    def test_accomplishment_list_supports_server_side_keyword_search(self):
        admin = User.objects.create_user(
            username='port_admin', email='port_admin@example.test'
        )
        OrganizationRole.objects.create(
            user=admin, organization=self.org, role='Admin'
        )
        Accomplishment.objects.create(
            user_id=self.evaluatee,
            organization_id=self.org,
            title='Hackathon Grand Prize',
            description='Built campus app',
            type='award',
            date_completed=timezone.now(),
            status='Pending',
        )
        Accomplishment.objects.create(
            user_id=self.evaluator,
            organization_id=self.org,
            title='Monthly Budget Report',
            description='Finance review',
            type='project',
            date_completed=timezone.now(),
            status='Pending',
        )
        self.client.force_authenticate(admin)
        self.client.credentials(HTTP_X_ORGANIZATION_ID=str(self.org.pk))
        resp = self.client.get(
            f"{reverse('accomplishments-list')}?q=hackathon"
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['count'], 1)
        self.assertEqual(
            resp.data['results'][0]['title'], 'Hackathon Grand Prize'
        )
