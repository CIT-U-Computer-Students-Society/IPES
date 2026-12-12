"""Centralized, row-locked state transitions for evaluations.

Lock ordering rule: always acquire ``EvaluationForm`` before
``EvaluationAssignment`` so lifecycle transitions, question mutations, and
response submissions serialize without deadlocks.
"""

from django.core.exceptions import ValidationError as ModelValidationError
from django.db import models, transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.audit.utils import AuditActions, log_action
from .models import EvaluationAssignment, EvaluationForm, Question, Response

QUESTION_CONTENT_FIELDS = (
    'text',
    'input_type',
    'weight',
    'is_required',
    'min_value',
    'max_value',
)


def _lock_form(form_id, org_id):
    try:
        return EvaluationForm.objects.select_for_update().get(
            pk=form_id,
            organization_id=org_id,
            is_deleted=False,
        )
    except EvaluationForm.DoesNotExist as exc:
        raise NotFound('Evaluation form not found.') from exc


def reset_completed_assignments_locked(form):
    """Reset completed assignments for a locked EvaluationForm to In Progress.

    Caller MUST hold ``select_for_update()`` on ``form`` inside a transaction.
    Returns the number of assignments reset.
    """
    completed_ids = list(
        EvaluationAssignment.objects.select_for_update()
        .filter(
            form_id=form,
            status=EvaluationAssignment.Status.COMPLETED,
        )
        .values_list('pk', flat=True)
    )
    if not completed_ids:
        return 0
    return EvaluationAssignment.objects.filter(pk__in=completed_ids).update(
        status=EvaluationAssignment.Status.IN_PROGRESS,
        submitted_at=None,
        total_score=None,
    )


def question_content_changed(old_question, validated_data):
    """Compare coerced validated fields against the persisted Question."""
    for field in QUESTION_CONTENT_FIELDS:
        if field not in validated_data:
            continue
        if getattr(old_question, field) != validated_data[field]:
            return True
    return False


@transaction.atomic
def activate_form(form_id, org_id, actor, request=None):
    """Transition EvaluationForm: Draft -> Active."""
    form = _lock_form(form_id, org_id)

    if form.status == EvaluationForm.Status.ACTIVE:
        raise ValidationError({'error': 'Form is already active'})
    if form.status == EvaluationForm.Status.RELEASED:
        raise ValidationError({
            'error': 'Released forms cannot be re-activated.',
        })
    if not form.questions.exists():
        raise ValidationError({
            'error': (
                'Form must have at least one question before it can be '
                'activated.'
            ),
        })

    form.status = EvaluationForm.Status.ACTIVE
    form.save(update_fields=['status', 'updated_at'])

    log_action(
        actor,
        AuditActions.FORM_PUBLISHED,
        request,
        organization_id=form.organization_id_id,
        form_title=form.title,
        form_id=str(form.id),
    )
    return form


@transaction.atomic
def deactivate_form(form_id, org_id, actor, request=None):
    """Transition EvaluationForm: Active -> Draft."""
    form = _lock_form(form_id, org_id)

    if form.status == EvaluationForm.Status.DRAFT:
        raise ValidationError({'error': 'Form is already inactive'})
    if form.status == EvaluationForm.Status.RELEASED:
        raise ValidationError({
            'error': 'Released forms cannot be deactivated.',
        })

    form.status = EvaluationForm.Status.DRAFT
    form.save(update_fields=['status', 'updated_at'])

    log_action(
        actor,
        AuditActions.FORM_UNPUBLISHED,
        request,
        organization_id=form.organization_id_id,
        form_title=form.title,
        form_id=str(form.id),
    )
    return form


@transaction.atomic
def release_form_results(form_id, org_id, actor, request=None):
    """Transition EvaluationForm: Active -> Released."""
    form = _lock_form(form_id, org_id)

    if form.status == EvaluationForm.Status.RELEASED:
        raise ValidationError({'error': 'Results are already released'})
    if form.status != EvaluationForm.Status.ACTIVE:
        raise ValidationError({
            'error': (
                'Only active forms can have results released. Activate the '
                'form before releasing results.'
            ),
        })
    if not form.questions.exists():
        raise ValidationError({
            'error': (
                'Form must have at least one question before results can be '
                'released.'
            ),
        })

    form.status = EvaluationForm.Status.RELEASED
    form.save(update_fields=['status', 'updated_at'])

    log_action(
        actor,
        AuditActions.FORM_RESULTS_RELEASED,
        request,
        organization_id=form.organization_id_id,
        form_title=form.title,
        form_id=str(form.id),
    )
    return form


@transaction.atomic
def soft_delete_form(form_id, org_id, actor, request=None):
    """Soft-delete an EvaluationForm while preserving pre-delete status.

    Active forms are demoted to Draft so ``evaluation_form_deleted_not_active``
    is always respected; Released forms retain Released status for history.
    """
    form = _lock_form(form_id, org_id)

    form.is_deleted = True
    if form.status == EvaluationForm.Status.ACTIVE:
        form.status = EvaluationForm.Status.DRAFT
    form.save(update_fields=['is_deleted', 'status', 'updated_at'])

    log_action(
        actor,
        AuditActions.FORM_DELETED,
        request,
        organization_id=form.organization_id_id,
        form_title=form.title,
        form_id=str(form.id),
    )
    return form


@transaction.atomic
def duplicate_form(form_id, org_id, actor, request=None):
    """Atomically duplicate an EvaluationForm and its questions as a Draft."""
    source = _lock_form(form_id, org_id)

    new_form = EvaluationForm.objects.create(
        organization_id=source.organization_id,
        title=f'{source.title} (Copy)',
        description=source.description,
        start_date=source.start_date,
        end_date=source.end_date,
        created_by=actor,
        status=EvaluationForm.Status.DRAFT,
    )

    source_questions = list(source.questions.order_by('order', 'id'))
    if source_questions:
        Question.objects.bulk_create([
            Question(
                form_id=new_form,
                text=q.text,
                input_type=q.input_type,
                order=index,
                weight=q.weight,
                is_required=q.is_required,
                min_value=q.min_value,
                max_value=q.max_value,
            )
            for index, q in enumerate(source_questions, start=1)
        ])

    log_action(
        actor,
        AuditActions.FORM_DUPLICATED,
        request,
        organization_id=source.organization_id_id,
        original_form_id=str(source.id),
        new_form_id=str(new_form.id),
    )
    return new_form


@transaction.atomic
def sync_form_questions(form_id, org_id, items, actor, request=None):
    """Atomically sync the full ordered question list for a form.

    Creates, updates, deletes, and normalizes ordering (1..N) inside a single
    transaction under ``EvaluationForm.select_for_update()``. Resets
    ``Completed`` assignments once if any question was created, deleted, or had
    content fields modified.
    """
    form = _lock_form(form_id, org_id)

    if form.status == EvaluationForm.Status.RELEASED:
        raise ValidationError({
            'form_id': (
                'Cannot modify questions on a form with released results.'
            ),
        })

    if form.status == EvaluationForm.Status.ACTIVE and len(items) == 0:
        raise ValidationError({
            'questions': 'Active forms must have at least one question.',
        })

    existing_by_id = {q.pk: q for q in form.questions.all()}
    seen_ids = set()
    content_changed = False

    for item in items:
        q_id = item.get('id')
        if q_id is None:
            continue
        if q_id in seen_ids:
            raise ValidationError({
                'questions': f'Duplicate question id {q_id} in payload.',
            })
        if q_id not in existing_by_id:
            raise ValidationError({
                'questions': f'Question {q_id} does not belong to this form.',
            })
        seen_ids.add(q_id)

    deleted_ids = set(existing_by_id.keys()) - seen_ids
    if deleted_ids:
        Response.objects.filter(question_id_id__in=deleted_ids).delete()
        Question.objects.filter(form_id=form, pk__in=deleted_ids).delete()
        content_changed = True

    for order_index, item in enumerate(items, start=1):
        q_id = item.get('id')
        field_values = {
            'text': item['text'],
            'input_type': item['input_type'],
            'order': order_index,
            'weight': item.get('weight'),
            'is_required': item.get('is_required', True),
            'min_value': item.get('min_value'),
            'max_value': item.get('max_value'),
        }
        if q_id is not None:
            question = existing_by_id[q_id]
            if question_content_changed(question, field_values):
                content_changed = True
            dirty_fields = []
            for key, value in field_values.items():
                if getattr(question, key) != value:
                    setattr(question, key, value)
                    dirty_fields.append(key)
            if dirty_fields:
                try:
                    question.full_clean()
                except ModelValidationError as exc:
                    raise ValidationError(
                        exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
                    ) from exc
                question.save(update_fields=dirty_fields)
        else:
            question = Question(form_id=form, **field_values)
            try:
                question.full_clean()
            except ModelValidationError as exc:
                raise ValidationError(
                    exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
                ) from exc
            question.save()
            content_changed = True

    reset_count = 0
    if content_changed:
        reset_count = reset_completed_assignments_locked(form)

    ordered_questions = list(form.questions.order_by('order', 'id'))
    log_action(
        actor,
        AuditActions.FORM_UPDATED,
        request,
        organization_id=form.organization_id_id,
        form_title=form.title,
        form_id=str(form.id),
        question_count=str(len(ordered_questions)),
        assignments_reset=str(reset_count),
    )
    return ordered_questions, reset_count


def cancel_member_assignments(user_ids, org_id=None):
    """Cancel Pending/In Progress assignments for deactivated users/members.

    Completed assignments are preserved as immutable historical records.
    """
    ids = [uid for uid in user_ids if uid is not None]
    if not ids:
        return 0
    qs = EvaluationAssignment.objects.filter(
        status__in=[
            EvaluationAssignment.Status.PENDING,
            EvaluationAssignment.Status.IN_PROGRESS,
        ],
        form_id__is_deleted=False,
    ).exclude(
        form_id__status=EvaluationForm.Status.RELEASED,
    ).filter(
        models.Q(evaluator_id_id__in=ids) | models.Q(evaluatee_id_id__in=ids),
    )
    if org_id is not None:
        qs = qs.filter(form_id__organization_id=org_id)
    return qs.update(status=EvaluationAssignment.Status.CANCELLED)


def cancel_organization_assignments(org_id):
    """Cancel Pending/In Progress assignments when an organization is deleted."""
    return EvaluationAssignment.objects.filter(
        form_id__organization_id=org_id,
        status__in=[
            EvaluationAssignment.Status.PENDING,
            EvaluationAssignment.Status.IN_PROGRESS,
        ],
    ).update(status=EvaluationAssignment.Status.CANCELLED)
