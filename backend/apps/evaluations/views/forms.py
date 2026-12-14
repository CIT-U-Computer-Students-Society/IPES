"""
EvaluationForm ViewSet — CRUD, lifecycle actions, question sync, and analytics.
"""

from django.db import transaction
from django.db.models import Count, Q
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response as DRFResponse

from apps.audit.utils import AuditActions, log_action
from apps.organizations.access import (
    EvaluationOrganizationPermission,
    active_organization,
    require_organization_admin,
)

from ..lifecycle import (
    activate_form,
    deactivate_form,
    duplicate_form,
    release_form_results,
    soft_delete_form,
    sync_form_questions,
)
from ..models import EvaluationAssignment, EvaluationForm
from ..serializers import (
    EvaluationFormCreateSerializer,
    EvaluationFormSerializer,
    QuestionSerializer,
    QuestionSyncSerializer,
)
from .analytics import compute_form_analytics


class EvaluationFormViewSet(viewsets.ModelViewSet):
    """ViewSet for EvaluationForm CRUD operations"""
    queryset = EvaluationForm.objects.all()
    permission_classes = [
        permissions.IsAuthenticated,
        EvaluationOrganizationPermission,
    ]

    def get_serializer_class(self):
        if self.action == 'create':
            return EvaluationFormCreateSerializer
        return EvaluationFormSerializer

    def get_queryset(self):
        """Filter forms based on organization"""
        queryset = EvaluationForm.objects.filter(is_deleted=False)
        org_id = active_organization(self.request)
        status_param = self.request.query_params.get('status')

        if org_id:
            queryset = queryset.filter(organization_id=org_id)
        if status_param is not None:
            if status_param not in EvaluationForm.Status.values:
                raise ValidationError({
                    'status': (
                        'Invalid status. Must be one of: '
                        f"{', '.join(EvaluationForm.Status.values)}."
                    ),
                })
            queryset = queryset.filter(status=status_param)

        if self.action in ('list', 'retrieve'):
            return (
                queryset.select_related('created_by')
                .annotate(
                    assignments_count=Count(
                        'evaluationassignment',
                        filter=~Q(
                            evaluationassignment__status=(
                                EvaluationAssignment.Status.CANCELLED
                            )
                        ),
                    ),
                    completed_assignments_count=Count(
                        'evaluationassignment',
                        filter=Q(
                            evaluationassignment__status=(
                                EvaluationAssignment.Status.COMPLETED
                            )
                        ),
                    ),
                    in_progress_assignments_count=Count(
                        'evaluationassignment',
                        filter=Q(
                            evaluationassignment__status=(
                                EvaluationAssignment.Status.IN_PROGRESS
                            )
                        ),
                    ),
                    pending_assignments_count=Count(
                        'evaluationassignment',
                        filter=Q(
                            evaluationassignment__status=(
                                EvaluationAssignment.Status.PENDING
                            )
                        ),
                    ),
                )
                .prefetch_related('questions')
                .order_by('-id')
            )

        return queryset.order_by('-id')

    @transaction.atomic
    def perform_create(self, serializer):
        """Set created_by to current user and log creation"""
        form = serializer.save(created_by=self.request.user)
        log_action(
            self.request.user,
            AuditActions.FORM_CREATED,
            self.request,
            organization_id=form.organization_id_id,
            form_title=form.title,
            form_id=str(form.id),
        )

    @transaction.atomic
    def perform_update(self, serializer):
        """Update form and log the change"""
        form = serializer.save()
        log_action(
            self.request.user,
            AuditActions.FORM_UPDATED,
            self.request,
            organization_id=form.organization_id_id,
            form_title=form.title,
            form_id=str(form.id),
        )

    @action(detail=True, methods=['post'])
    def activate(self, request, pk=None):
        """Transition Draft -> Active"""
        form = self.get_object()
        form = activate_form(
            form.pk,
            active_organization(request),
            request.user,
            request,
        )
        return DRFResponse({
            'message': 'Form activated successfully',
            'status': form.status,
        })

    @action(detail=True, methods=['post'])
    def deactivate(self, request, pk=None):
        """Transition Active -> Draft"""
        form = self.get_object()
        form = deactivate_form(
            form.pk,
            active_organization(request),
            request.user,
            request,
        )
        return DRFResponse({
            'message': 'Form deactivated successfully',
            'status': form.status,
        })

    @action(detail=True, methods=['post'])
    def release_results(self, request, pk=None):
        """Transition Active -> Released"""
        form = self.get_object()
        form = release_form_results(
            form.pk,
            active_organization(request),
            request.user,
            request,
        )
        return DRFResponse({
            'message': 'Results released successfully',
            'status': form.status,
        })

    def destroy(self, request, *args, **kwargs):
        """Soft delete a form"""
        form = self.get_object()
        soft_delete_form(
            form.pk,
            active_organization(request),
            request.user,
            request,
        )
        return DRFResponse(
            {'message': 'Form deleted successfully.'},
            status=status.HTTP_204_NO_CONTENT,
        )

    @action(detail=True, methods=['get'])
    def questions(self, request, pk=None):
        """Get all questions for a form"""
        form = self.get_object()
        questions = form.questions.all().order_by('order', 'id')
        serializer = QuestionSerializer(questions, many=True)
        return DRFResponse(serializer.data)

    @action(detail=True, methods=['put'], url_path='sync-questions')
    def sync_questions(self, request, pk=None):
        """Atomically create, update, delete, and reorder all form questions."""
        form = self.get_object()
        payload = QuestionSyncSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        questions, reset_count = sync_form_questions(
            form.pk,
            active_organization(request),
            payload.validated_data['questions'],
            request.user,
            request,
        )
        return DRFResponse({
            'questions': QuestionSerializer(questions, many=True).data,
            'assignments_reset': reset_count,
        })

    @action(detail=True, methods=['get'])
    def completed_count(self, request, pk=None):
        """Get count of completed assignments for this form - used for edit warning"""
        form = self.get_object()
        count = EvaluationAssignment.objects.filter(
            form_id=form,
            status=EvaluationAssignment.Status.COMPLETED,
        ).count()
        return DRFResponse({'completed_count': count})

    @action(detail=True, methods=['post'])
    def duplicate(self, request, pk=None):
        """Atomically duplicate a form with its questions as a Draft"""
        form = self.get_object()
        new_form = duplicate_form(
            form.pk,
            active_organization(request),
            request.user,
            request,
        )
        serializer = EvaluationFormSerializer(new_form)
        return DRFResponse(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'])
    def analytics(self, request, pk=None):
        """Get comprehensive analytics for a specific evaluation form"""
        require_organization_admin(request)
        form = self.get_object()
        data = compute_form_analytics(form)
        return DRFResponse(data)

    @action(detail=True, methods=['get'])
    def analytics_export(self, request, pk=None):
        """Load detailed answers only when an administrator requests an export."""
        require_organization_admin(request)
        return DRFResponse(
            compute_form_analytics(self.get_object(), include_raw=True)
        )
