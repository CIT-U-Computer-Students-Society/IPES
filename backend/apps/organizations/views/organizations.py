"""
Organization ViewSet — CRUD, join-by-code, member management, analytics.
"""

from django.db import transaction
from django.db.models import Count, F, Q, Value
from django.db.models.functions import Greatest
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import (
    MethodNotAllowed,
    PermissionDenied,
    ValidationError,
)
from rest_framework.response import Response

from apps.audit.utils import AuditActions, log_action
from apps.evaluations.lifecycle import (
    cancel_member_assignments,
    cancel_organization_assignments,
)
from apps.organizations.access import (
    active_organization,
    is_organization_admin,
)
from apps.validation import positive_id

from ..models import (
    JoinRequest,
    Membership,
    Organization,
    OrganizationRole,
    OrganizationUnit,
    PositionType,
    UnitType,
)
from ..serializers import OrganizationSerializer


class OrganizationViewSet(viewsets.ModelViewSet):
    """ViewSet for Organization CRUD"""
    queryset = Organization.objects.filter(is_active=True).order_by('id')
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def update(self, request, *args, **kwargs):
        org = self.get_object()
        org_id = active_organization(request)
        if org.pk != org_id or not is_organization_admin(request, org_id):
            raise PermissionDenied(
                'Only an administrator of the active organization can update it.'
            )
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        previous = serializer.instance
        changed_fields = sorted(
            name for name, value in serializer.validated_data.items()
            if getattr(previous, name) != value
        )
        org = serializer.save()
        if changed_fields:
            log_action(
                self.request.user,
                AuditActions.ORG_UPDATED,
                self.request,
                organization_id=org.pk,
                fields=','.join(changed_fields),
            )

    def destroy(self, request, *args, **kwargs):
        """Organization removal must use the confirmed soft-deactivation flow."""
        raise MethodNotAllowed(
            'DELETE',
            detail=(
                'Use the delete-organization action to deactivate an '
                'organization.'
            ),
        )

    def create(self, request, *args, **kwargs):
        """Override create to provide specific validation errors for duplicate codes."""
        code = request.data.get('code')
        if code:
            existing_org = Organization.objects.filter(code=code).first()
            if existing_org:
                if existing_org.is_active:
                    return Response(
                        {
                            'error': (
                                f'The code "{code}" is currently in use by '
                                'another active organization.'
                            ),
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                return Response(
                    {
                        'error': (
                            f'The code "{code}" belonged to a deleted '
                            'organization and is permanently retired.'
                        ),
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        return super().create(request, *args, **kwargs)

    @transaction.atomic
    def perform_create(self, serializer):
        """Log organization creation and assign founder as Admin"""
        org = serializer.save()

        OrganizationRole.objects.create(
            user=self.request.user,
            organization=org,
            role='Admin',
        )

        log_action(
            self.request.user,
            AuditActions.ORG_CREATED,
            self.request,
            organization_id=org.id,
            org_name=org.name,
            org_id=str(org.id),
        )

    @action(detail=False, methods=['post'])
    def join_by_code(self, request):
        """Allows users to submit a join request using a unique organization code"""
        code = request.data.get('code')
        if not code:
            return Response(
                {'error': 'Code is required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            org = Organization.objects.select_for_update().filter(
                code=code, is_active=True
            ).first()
            if not org:
                return Response(
                    {'error': 'Invalid organization code'},
                    status=status.HTTP_404_NOT_FOUND,
                )

            if OrganizationRole.objects.filter(
                user=request.user, organization=org, is_active=True
            ).exists():
                return Response(
                    {'error': 'You are already a member of this organization'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            existing = JoinRequest.objects.select_for_update().filter(
                user=request.user, organization=org
            ).first()
            if existing and existing.status == 'Pending':
                return Response(
                    {'error': 'You already have a pending join request'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            JoinRequest.objects.update_or_create(
                user=request.user,
                organization=org,
                defaults={'status': 'Pending'},
            )

            log_action(
                request.user,
                AuditActions.ORG_JOIN_REQUESTED,
                request,
                organization_id=org.id,
                org_name=org.name,
            )

        return Response(
            {'message': 'Join request submitted successfully'},
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], url_path='remove-member')
    def remove_member(self, request, pk=None):
        """
        Organizational-level removal of a member.
        Atomically deactivates OrganizationRole, active Memberships, and
        cancels pending/in-progress evaluation assignments.
        """
        org = self.get_object()
        header_org = request.headers.get('X-Organization-Id')
        if header_org and str(header_org) != str(org.id):
            raise ValidationError({
                'organization_id': (
                    'Organization header does not match target organization.'
                ),
            })
        raw_user_id = request.data.get('user_id')
        if raw_user_id is None or str(raw_user_id).strip() == '':
            return Response(
                {'error': 'user_id is required'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user_id = positive_id(raw_user_id, 'user_id')

        with transaction.atomic():
            org = Organization.objects.select_for_update().get(
                pk=org.pk, is_active=True
            )
            if not OrganizationRole.objects.filter(
                user=request.user,
                organization=org,
                role='Admin',
                is_active=True,
            ).exists():
                return Response(
                    {
                        'error': (
                            'Not authorized to remove members from this '
                            'organization'
                        ),
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            if user_id == request.user.id:
                return Response(
                    {'error': 'You cannot remove yourself from the organization.'},
                    status=status.HTTP_403_FORBIDDEN,
                )

            role = OrganizationRole.objects.select_for_update().filter(
                user_id=user_id,
                organization=org,
                is_active=True,
            ).first()
            if not role:
                return Response(
                    {'error': 'Active member not found in this organization.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

            role.is_active = False
            role.save(update_fields=['is_active'])

            current_date = timezone.now().date()
            Membership.objects.filter(
                user_id=user_id,
                unit_id__organization_id=org,
                is_active=True,
            ).update(
                is_active=False,
                date_end=Greatest(F('date_start'), Value(current_date)),
            )

            cancel_member_assignments([user_id], org_id=org.id)

            from apps.users.models import User
            target_user = User.objects.filter(id=user_id).first()
            log_action(
                request.user,
                AuditActions.USER_DEACTIVATED,
                request,
                organization_id=org.id,
                org_name=org.name,
                target_user_email=(
                    target_user.email if target_user else f'User ID: {user_id}'
                ),
            )

        return Response(
            {'message': 'Member removed from organization successfully'}
        )

    @action(detail=True, methods=['post'], url_path='set-member-role')
    def set_member_role(self, request, pk=None):
        """
        Update an active user's role (Admin/Member) within the organization.
        Only Admins can call this.
        """
        org = self.get_object()
        header_org = request.headers.get('X-Organization-Id')
        if header_org and str(header_org) != str(org.id):
            raise ValidationError({
                'organization_id': (
                    'Organization header does not match target organization.'
                ),
            })
        raw_user_id = request.data.get('user_id')
        new_role = request.data.get('role')

        if raw_user_id is None or str(raw_user_id).strip() == '' or not new_role:
            return Response(
                {'error': 'user_id and role are required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if new_role not in ('Admin', 'Member'):
            return Response(
                {'error': 'role must be "Admin" or "Member"'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user_id = positive_id(raw_user_id, 'user_id')

        with transaction.atomic():
            org = Organization.objects.select_for_update().get(
                pk=org.pk, is_active=True
            )
            if not OrganizationRole.objects.filter(
                user=request.user,
                organization=org,
                role='Admin',
                is_active=True,
            ).exists():
                return Response(
                    {
                        'error': (
                            'Not authorized to change roles in this organization'
                        ),
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            if request.user.id == user_id and new_role == 'Member':
                return Response(
                    {'error': 'You cannot revoke your own admin privileges.'},
                    status=status.HTTP_403_FORBIDDEN,
                )

            org_role = OrganizationRole.objects.select_for_update().filter(
                user_id=user_id,
                organization=org,
                is_active=True,
            ).first()
            if not org_role:
                return Response(
                    {
                        'error': (
                            'User does not have an active OrganizationRole in '
                            'this org'
                        ),
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            org_role.role = new_role
            org_role.save(update_fields=['role'])

            from apps.users.models import User
            target_user = User.objects.filter(id=user_id).first()
            log_action(
                request.user,
                AuditActions.USER_UPDATED,
                request,
                organization_id=org.id,
                target_user_email=(
                    target_user.email if target_user else f'User ID: {user_id}'
                ),
                detail=f'Role changed to {new_role} in {org.name}',
            )

        return Response(
            {'message': f'Role updated to {new_role} successfully'}
        )

    @action(detail=True, methods=['post'], url_path='delete-organization')
    def delete_organization(self, request, pk=None):
        """
        Permanently soft-delete an organization and atomically cascade
        deactivations across memberships, roles, taxonomy, join requests,
        and incomplete evaluation assignments.
        """
        org = self.get_object()
        header_org = request.headers.get('X-Organization-Id')
        if header_org and str(header_org) != str(org.id):
            raise ValidationError({
                'organization_id': (
                    'Organization header does not match target organization.'
                ),
            })

        # Verify administrator authorization BEFORE validating code/password
        # so non-admins cannot probe organization codes.
        is_admin = OrganizationRole.objects.filter(
            user=request.user,
            organization=org,
            role='Admin',
            is_active=True,
        ).exists()
        if not is_admin:
            return Response(
                {'error': 'Only Administrators can delete this organization.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        code = request.data.get('code')
        password = request.data.get('password')

        if not code or not password:
            return Response(
                {
                    'error': (
                        'Both organization code and your admin password are '
                        'required.'
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if code != org.code:
            return Response(
                {'error': 'The provided organization code does not match.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not request.user.check_password(password):
            return Response(
                {'error': 'Incorrect password.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            org = Organization.objects.select_for_update().get(pk=org.pk)
            if not org.is_active:
                return Response(
                    {'error': 'Organization is already deleted.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            current_date = timezone.now().date()

            Membership.objects.filter(
                unit_id__organization_id=org,
                is_active=True,
            ).update(
                is_active=False,
                date_end=Greatest(F('date_start'), Value(current_date)),
            )

            OrganizationRole.objects.filter(
                organization=org,
                is_active=True,
            ).update(is_active=False)

            PositionType.objects.filter(
                organization_id=org,
                is_active=True,
            ).update(is_active=False)

            OrganizationUnit.objects.filter(
                organization_id=org,
                is_active=True,
            ).update(is_active=False)

            UnitType.objects.filter(
                organization_id=org,
                is_active=True,
            ).update(is_active=False)

            JoinRequest.objects.filter(
                organization=org,
                status='Pending',
            ).update(status='Rejected')

            cancel_organization_assignments(org.id)

            org.is_active = False
            org.save(update_fields=['is_active'])

            log_action(
                request.user,
                AuditActions.ORG_UPDATED,
                request,
                organization_id=org.id,
                detail=(
                    'Organization formally deleted (soft-deactivated) by Head '
                    'Admin'
                ),
                org_name=org.name,
                org_id=str(org.id),
            )

        return Response(
            {
                'message': (
                    f'Organization {org.name} has been successfully deleted.'
                ),
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=['get'])
    def unit_completion_stats(self, request):
        """
        Get evaluation completion statistics by unit for the active
        organization.
        """
        from apps.evaluations.models import EvaluationAssignment

        org_id = active_organization(request)
        units = list(
            OrganizationUnit.objects.filter(
                organization_id=org_id, is_active=True
            ).select_related('type_id')
        )
        if not units:
            return Response([])

        unit_ids = [unit.id for unit in units]
        members_by_unit = {uid: set() for uid in unit_ids}
        all_member_ids = set()
        for unit_id, user_id in (
            Membership.objects.filter(
                unit_id_id__in=unit_ids,
                is_active=True,
                user_id__is_active=True,
            )
            .values_list('unit_id_id', 'user_id_id')
            .distinct()
        ):
            members_by_unit[unit_id].add(user_id)
            all_member_ids.add(user_id)

        counts_by_evaluatee = {}
        if all_member_ids:
            rows = (
                EvaluationAssignment.objects.filter(
                    form_id__organization_id=org_id,
                    form_id__is_deleted=False,
                    evaluatee_id_id__in=all_member_ids,
                )
                .exclude(status=EvaluationAssignment.Status.CANCELLED)
                .values('evaluatee_id_id')
                .annotate(
                    total=Count('id'),
                    completed=Count(
                        'id',
                        filter=Q(status=EvaluationAssignment.Status.COMPLETED),
                    ),
                )
            )
            counts_by_evaluatee = {
                row['evaluatee_id_id']: (row['total'], row['completed'])
                for row in rows
            }

        stats = []
        for unit in units:
            member_user_ids = members_by_unit[unit.id]
            total = sum(
                counts_by_evaluatee.get(uid, (0, 0))[0]
                for uid in member_user_ids
            )
            completed = sum(
                counts_by_evaluatee.get(uid, (0, 0))[1]
                for uid in member_user_ids
            )
            completion_percentage = (
                round((completed / total * 100), 1) if total > 0 else 0
            )

            stats.append({
                'unit_id': unit.id,
                'unit_name': unit.name,
                'unit_type': unit.type_id.name if unit.type_id else None,
                'total_members': len(member_user_ids),
                'total_assignments': total,
                'completed_assignments': completed,
                'completion_percentage': completion_percentage,
            })

        stats.sort(key=lambda x: x['completion_percentage'], reverse=True)

        return Response(stats)

    @action(detail=False, methods=['get'])
    def analytics_summary(self, request):
        """
        Get comprehensive analytics summary for the active organization
        dashboard.
        """
        from apps.evaluations.models import EvaluationAssignment
        from apps.portfolio.models import Accomplishment

        org_id = active_organization(request)

        units_qs = OrganizationUnit.objects.filter(
            organization_id=org_id, is_active=True
        )
        memberships_qs = Membership.objects.filter(
            unit_id__in=units_qs,
            is_active=True,
            user_id__is_active=True,
        )

        total_members = memberships_qs.values('user_id').distinct().count()
        total_units = units_qs.count()
        total_users = (
            OrganizationRole.objects.filter(
                organization_id=org_id,
                is_active=True,
                user__is_active=True,
            )
            .values('user_id')
            .distinct()
            .count()
        )

        member_user_ids = memberships_qs.values_list('user_id', flat=True)
        assignment_counts = (
            EvaluationAssignment.objects.filter(
                form_id__organization_id=org_id,
                form_id__is_deleted=False,
                evaluatee_id__in=member_user_ids,
            )
            .exclude(status=EvaluationAssignment.Status.CANCELLED)
            .aggregate(
                total=Count('id'),
                completed=Count(
                    'id',
                    filter=Q(status=EvaluationAssignment.Status.COMPLETED),
                ),
                in_progress=Count(
                    'id',
                    filter=Q(status=EvaluationAssignment.Status.IN_PROGRESS),
                ),
                pending=Count(
                    'id',
                    filter=Q(status=EvaluationAssignment.Status.PENDING),
                ),
            )
        )

        total_assignments = assignment_counts['total']
        completed_assignments = assignment_counts['completed']
        in_progress_assignments = assignment_counts['in_progress']
        pending_assignments = assignment_counts['pending']

        overall_completion = (
            round((completed_assignments / total_assignments * 100), 1)
            if total_assignments > 0
            else 0
        )

        pending_accomplishments = 0
        pending_join_requests = 0
        if is_organization_admin(request, org_id):
            pending_accomplishments = Accomplishment.objects.filter(
                organization_id=org_id, status='Pending'
            ).count()
            pending_join_requests = JoinRequest.objects.filter(
                organization_id=org_id, status='Pending'
            ).count()

        return Response({
            'total_organizations': 1,
            'total_units': total_units,
            'total_members': total_members,
            'total_users': total_users,
            'total_assignments': total_assignments,
            'completed_assignments': completed_assignments,
            'in_progress_assignments': in_progress_assignments,
            'pending_assignments': pending_assignments,
            'overall_completion_rate': overall_completion,
            'pending_accomplishments': pending_accomplishments,
            'pending_join_requests': pending_join_requests,
        })
