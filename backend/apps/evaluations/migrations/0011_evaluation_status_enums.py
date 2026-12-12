from django.db import migrations, models
from django.utils import timezone


def backfill_evaluation_statuses(apps, schema_editor):
    EvaluationForm = apps.get_model('evaluations', 'EvaluationForm')
    EvaluationAssignment = apps.get_model('evaluations', 'EvaluationAssignment')
    alias = schema_editor.connection.alias

    EvaluationForm.objects.using(alias).filter(results_released=True).update(
        status='Released',
    )
    EvaluationForm.objects.using(alias).filter(
        results_released=False,
        is_active=True,
        is_deleted=False,
    ).update(status='Active')
    EvaluationForm.objects.using(alias).exclude(
        status__in=['Active', 'Released'],
    ).update(status='Draft')
    # Enforce deleted-not-active invariant for any legacy rows
    EvaluationForm.objects.using(alias).filter(
        is_deleted=True,
        status='Active',
    ).update(status='Draft')
    # Ensure any legacy Completed assignment has submitted_at
    EvaluationAssignment.objects.using(alias).filter(
        status='Completed',
        submitted_at__isnull=True,
    ).update(submitted_at=timezone.now())


def reverse_evaluation_statuses(apps, schema_editor):
    EvaluationForm = apps.get_model('evaluations', 'EvaluationForm')
    EvaluationAssignment = apps.get_model('evaluations', 'EvaluationAssignment')
    alias = schema_editor.connection.alias

    EvaluationForm.objects.using(alias).filter(status='Released').update(
        is_active=False,
        results_released=True,
    )
    EvaluationForm.objects.using(alias).filter(status='Active').update(
        is_active=True,
        results_released=False,
    )
    EvaluationForm.objects.using(alias).filter(status='Draft').update(
        is_active=False,
        results_released=False,
    )
    EvaluationAssignment.objects.using(alias).filter(status='Cancelled').update(
        status='Pending',
    )


class Migration(migrations.Migration):

    dependencies = [
        ('evaluations', '0010_response_integrity_indexes'),
    ]

    operations = [
        migrations.AddField(
            model_name='evaluationform',
            name='status',
            field=models.CharField(
                choices=[
                    ('Draft', 'Draft'),
                    ('Active', 'Active'),
                    ('Released', 'Released'),
                ],
                default='Draft',
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name='evaluationassignment',
            name='status',
            field=models.CharField(
                choices=[
                    ('Pending', 'Pending'),
                    ('In Progress', 'In Progress'),
                    ('Completed', 'Completed'),
                    ('Cancelled', 'Cancelled'),
                ],
                default='Pending',
                max_length=50,
            ),
        ),
        migrations.RemoveConstraint(
            model_name='evaluationassignment',
            name='assignment_status_valid',
        ),
        migrations.RunPython(
            backfill_evaluation_statuses,
            reverse_evaluation_statuses,
        ),
        migrations.RemoveField(
            model_name='evaluationform',
            name='is_active',
        ),
        migrations.RemoveField(
            model_name='evaluationform',
            name='results_released',
        ),
        migrations.AddConstraint(
            model_name='evaluationform',
            constraint=models.CheckConstraint(
                condition=models.Q(
                    ('status__in', ['Draft', 'Active', 'Released']),
                ),
                name='evaluation_form_status_valid',
            ),
        ),
        migrations.AddConstraint(
            model_name='evaluationform',
            constraint=models.CheckConstraint(
                condition=models.Q(
                    ('is_deleted', True),
                    ('status', 'Active'),
                    _negated=True,
                ),
                name='evaluation_form_deleted_not_active',
            ),
        ),
        migrations.AddConstraint(
            model_name='evaluationassignment',
            constraint=models.CheckConstraint(
                condition=models.Q(
                    (
                        'status__in',
                        ['Pending', 'In Progress', 'Completed', 'Cancelled'],
                    ),
                ),
                name='assignment_status_valid',
            ),
        ),
        migrations.AddConstraint(
            model_name='evaluationassignment',
            constraint=models.CheckConstraint(
                condition=models.Q(
                    models.Q(
                        ('status', 'Completed'),
                        ('submitted_at__isnull', False),
                    ),
                    models.Q(('status', 'Completed'), _negated=True),
                    _connector='OR',
                ),
                name='assignment_completed_has_submitted_at',
            ),
        ),
    ]
