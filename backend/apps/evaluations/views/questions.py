"""
Question ViewSet — CRUD, bulk_create, reorder, and row-locked assignment reset.
"""

from django.db import models, transaction
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response as DRFResponse

from apps.organizations.access import (
    EvaluationOrganizationPermission,
    active_organization,
)
from apps.validation import positive_id

from ..lifecycle import (
    question_content_changed,
    reset_completed_assignments_locked,
)
from ..models import EvaluationForm, Question, Response
from ..serializers import QuestionBatchSerializer, QuestionSerializer


class QuestionViewSet(viewsets.ModelViewSet):
    """ViewSet for Question CRUD operations"""
    queryset = Question.objects.all()
    serializer_class = QuestionSerializer
    permission_classes = [
        permissions.IsAuthenticated,
        EvaluationOrganizationPermission,
    ]

    def get_queryset(self):
        """Filter questions by active organization and optional form_id"""
        queryset = Question.objects.filter(
            form_id__organization_id=active_organization(self.request),
            form_id__is_deleted=False,
        )
        form_id = self.request.query_params.get('form_id')
        if form_id:
            queryset = queryset.filter(form_id=positive_id(form_id, 'form_id'))
        return queryset.select_related('form_id').order_by('order', 'id')

    def _lock_form(self, form_id):
        return EvaluationForm.objects.select_for_update().get(
            pk=form_id,
            organization_id=active_organization(self.request),
            is_deleted=False,
        )

    @transaction.atomic
    def perform_create(self, serializer):
        """Save question and reset completed assignments for the form"""
        form_ref = serializer.validated_data.get('form_id')
        form = self._lock_form(form_ref.pk)
        if form.status == EvaluationForm.Status.RELEASED:
            raise ValidationError({
                'form_id': (
                    'Cannot modify questions on a form with released results.'
                ),
            })
        serializer.save()
        reset_completed_assignments_locked(form)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        """Update question and reset completed assignments only if content changed"""
        instance = self.get_object()
        form = self._lock_form(instance.form_id_id)
        if form.status == EvaluationForm.Status.RELEASED:
            raise ValidationError({
                'form_id': (
                    'Cannot modify questions on a form with released results.'
                ),
            })

        instance = Question.objects.select_for_update().get(pk=instance.pk)
        serializer = self.get_serializer(
            instance, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)

        content_changed = question_content_changed(
            instance, serializer.validated_data
        )
        serializer.save()

        if content_changed:
            reset_completed_assignments_locked(form)

        return DRFResponse(serializer.data)

    @transaction.atomic
    def perform_destroy(self, instance):
        """Delete question and related responses, guarding active forms' last question"""
        form = self._lock_form(instance.form_id_id)
        if form.status == EvaluationForm.Status.RELEASED:
            raise ValidationError({
                'form_id': (
                    'Cannot modify questions on a form with released results.'
                ),
            })
        if (
            form.status == EvaluationForm.Status.ACTIVE
            and form.questions.count() <= 1
        ):
            raise ValidationError({
                'form_id': (
                    'Cannot delete the last question of an active form. '
                    'Deactivate the form first.'
                ),
            })
        Response.objects.filter(question_id=instance).delete()
        instance.delete()
        reset_completed_assignments_locked(form)

    @action(detail=False, methods=['post'])
    @transaction.atomic
    def bulk_create(self, request):
        """Bulk create questions for a form"""
        payload = QuestionBatchSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        form_id = payload.validated_data['form_id']
        questions_data = payload.validated_data['questions']

        form = get_object_or_404(
            EvaluationForm.objects.select_for_update(),
            id=form_id,
            organization_id=active_organization(request),
            is_deleted=False,
        )
        if form.status == EvaluationForm.Status.RELEASED:
            raise ValidationError({
                'form_id': (
                    'Cannot modify questions on a form with released results.'
                ),
            })
        created_questions = Question.objects.bulk_create([
            Question(form_id=form, **question_data)
            for question_data in questions_data
        ])

        if created_questions:
            reset_completed_assignments_locked(form)

        serializer = QuestionSerializer(created_questions, many=True)
        return DRFResponse(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def reorder(self, request, pk=None):
        """Update question order"""
        question = self.get_object()
        form = self._lock_form(question.form_id_id)
        if form.status == EvaluationForm.Status.RELEASED:
            raise ValidationError({
                'form_id': (
                    'Cannot modify questions on a form with released results.'
                ),
            })
        new_order = request.data.get('order')

        if new_order is None:
            return DRFResponse(
                {'error': 'order is required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_order = question.order

        serializer = self.get_serializer(
            question, data={'order': new_order}, partial=True
        )
        serializer.is_valid(raise_exception=True)
        new_order = serializer.validated_data['order']
        serializer.save()

        if new_order > old_order:
            Question.objects.filter(
                form_id=form,
                order__gt=old_order,
                order__lte=new_order,
            ).exclude(pk=question.pk).update(order=models.F('order') - 1)
        elif new_order < old_order:
            Question.objects.filter(
                form_id=form,
                order__gte=new_order,
                order__lt=old_order,
            ).exclude(pk=question.pk).update(order=models.F('order') + 1)

        serializer = QuestionSerializer(question)
        return DRFResponse(serializer.data)
