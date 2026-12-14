from rest_framework import serializers
from .models import (
    EvaluationForm,
    Question,
    EvaluationAssignment,
    AssignmentRule,
    Response,
)
from apps.validation import ValidatedModelSerializer, FiniteFloatField
from apps.organizations.access import active_organization


class ScopedEvaluationSerializer(ValidatedModelSerializer):
    def validate(self, attrs):
        attrs = super().validate(attrs)
        request = self.context.get('request')
        if request:
            org_id = active_organization(request)
            organization = attrs.get('organization_id')
            form = attrs.get('form_id')
            if organization and organization.pk != org_id:
                raise serializers.ValidationError({
                    'organization_id': 'Use the active organization.',
                })
            if form and (form.organization_id_id != org_id or form.is_deleted):
                raise serializers.ValidationError({
                    'form_id': 'Form must belong to the active organization.',
                })
        if self.instance:
            for name in ('organization_id', 'form_id'):
                value = attrs.get(name)
                if value and value.pk != getattr(self.instance, name + '_id'):
                    raise serializers.ValidationError({
                        name: 'The parent relationship cannot be changed.',
                    })
        return attrs


class QuestionSerializer(ScopedEvaluationSerializer):
    """Serializer for Question model"""
    weight = FiniteFloatField(required=False, allow_null=True)

    class Meta:
        model = Question
        fields = [
            'id', 'form_id', 'text', 'input_type', 'order', 'weight',
            'is_required', 'min_value', 'max_value',
        ]
        read_only_fields = ['id']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        form = attrs.get('form_id') or (
            self.instance.form_id if self.instance else None
        )
        if form and form.status == EvaluationForm.Status.RELEASED:
            raise serializers.ValidationError({
                'form_id': (
                    'Cannot modify questions on a form with released results.'
                ),
            })
        return attrs


class QuestionCreateSerializer(ValidatedModelSerializer):
    """Serializer for creating questions with validation"""
    weight = FiniteFloatField(required=False, allow_null=True)

    class Meta:
        model = Question
        fields = [
            'id', 'text', 'input_type', 'order', 'weight',
            'is_required', 'min_value', 'max_value',
        ]
        read_only_fields = ['id']

    def validate_input_type(self, value):
        """Validate input type is allowed"""
        allowed_types = [
            'rating', 'text', 'dropdown', 'checkbox', 'textarea', 'number',
        ]
        if value not in allowed_types:
            raise serializers.ValidationError(
                f"Input type must be one of: {', '.join(allowed_types)}"
            )
        return value


class QuestionSyncItemSerializer(QuestionCreateSerializer):
    """Single question entry accepted by PUT /forms/{id}/sync-questions/."""
    id = serializers.IntegerField(
        min_value=1,
        max_value=2147483647,
        required=False,
        allow_null=True,
    )
    order = serializers.IntegerField(min_value=1, required=False, default=1)

    class Meta(QuestionCreateSerializer.Meta):
        read_only_fields = []


class QuestionSyncSerializer(serializers.Serializer):
    """Atomic question-list replacement payload for a form."""
    questions = QuestionSyncItemSerializer(many=True)


class EvaluationFormSerializer(ScopedEvaluationSerializer):
    """Serializer for EvaluationForm model"""
    questions = QuestionSerializer(many=True, read_only=True)
    created_by_name = serializers.CharField(
        source='created_by.email', read_only=True
    )
    assignments_count = serializers.SerializerMethodField()
    completed_assignments_count = serializers.SerializerMethodField()
    in_progress_assignments_count = serializers.SerializerMethodField()
    pending_assignments_count = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationForm
        fields = [
            'id', 'organization_id', 'title', 'description',
            'start_date', 'end_date', 'created_by', 'created_by_name',
            'status', 'is_deleted', 'created_at', 'updated_at',
            'questions', 'assignments_count', 'completed_assignments_count',
            'in_progress_assignments_count', 'pending_assignments_count',
        ]
        read_only_fields = [
            'id', 'created_by', 'is_deleted', 'created_at', 'updated_at',
            'assignments_count', 'completed_assignments_count',
            'in_progress_assignments_count', 'pending_assignments_count',
        ]

    def get_assignments_count(self, obj):
        return getattr(obj, 'assignments_count', 0)

    def get_completed_assignments_count(self, obj):
        return getattr(obj, 'completed_assignments_count', 0)

    def get_in_progress_assignments_count(self, obj):
        return getattr(obj, 'in_progress_assignments_count', 0)

    def get_pending_assignments_count(self, obj):
        return getattr(obj, 'pending_assignments_count', 0)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if self.instance:
            if (
                'status' in attrs
                and attrs['status'] != self.instance.status
            ):
                raise serializers.ValidationError({
                    'status': (
                        'Form lifecycle status must be changed through the '
                        'dedicated lifecycle endpoints.'
                    ),
                })
            if self.instance.status == EvaluationForm.Status.RELEASED:
                mutable_fields = ('title', 'description', 'start_date', 'end_date')
                for field in mutable_fields:
                    if field in attrs and attrs[field] != getattr(self.instance, field):
                        raise serializers.ValidationError({
                            'status': (
                                'Cannot edit form details after results have '
                                'been released.'
                            ),
                        })
        return attrs


class EvaluationFormCreateSerializer(ScopedEvaluationSerializer):
    """Serializer for creating evaluation forms with nested questions"""
    questions = QuestionCreateSerializer(many=True, required=False)

    class Meta:
        model = EvaluationForm
        fields = [
            'id', 'organization_id', 'title', 'description',
            'start_date', 'end_date', 'status', 'is_deleted', 'questions',
        ]
        read_only_fields = ['id', 'status', 'is_deleted']

    def validate(self, attrs):
        """Validate form dates"""
        attrs = super().validate(attrs)
        start_date = attrs.get('start_date')
        end_date = attrs.get('end_date')

        if start_date and end_date and start_date > end_date:
            raise serializers.ValidationError({
                'end_date': 'End date must be after start date',
            })

        return attrs

    def create(self, validated_data):
        """Create form in Draft status with optional nested questions"""
        questions_data = validated_data.pop('questions', [])
        validated_data['status'] = EvaluationForm.Status.DRAFT
        form = EvaluationForm.objects.create(**validated_data)

        for question_data in questions_data:
            Question.objects.create(form_id=form, **question_data)

        return form


class AssignmentRuleSerializer(ScopedEvaluationSerializer):
    """Serializer for AssignmentRule model"""
    evaluator_unit_name = serializers.CharField(
        source='evaluator_unit.name', read_only=True, default=None
    )
    evaluator_position_name = serializers.CharField(
        source='evaluator_position.name', read_only=True, default=None
    )
    evaluatee_unit_name = serializers.CharField(
        source='evaluatee_unit.name', read_only=True, default=None
    )
    evaluatee_position_name = serializers.CharField(
        source='evaluatee_position.name', read_only=True, default=None
    )

    class Meta:
        model = AssignmentRule
        fields = [
            'id', 'form_id',
            'evaluator_unit', 'evaluator_unit_name',
            'evaluator_position', 'evaluator_position_name',
            'evaluatee_unit', 'evaluatee_unit_name',
            'evaluatee_position', 'evaluatee_position_name',
            'exclude_self',
        ]
        read_only_fields = ['id']

    def validate(self, attrs):
        attrs = super().validate(attrs)
        form = attrs.get('form_id') or (
            self.instance.form_id if self.instance else None
        )
        if form and form.status == EvaluationForm.Status.RELEASED:
            raise serializers.ValidationError({
                'form_id': (
                    'Cannot modify assignment rules on a form with released '
                    'results.'
                ),
            })
        return attrs


class EvaluationAssignmentSerializer(serializers.ModelSerializer):
    """Serializer for EvaluationAssignment model"""
    evaluator_email = serializers.CharField(
        source='evaluator_id.email', read_only=True
    )
    evaluator_name = serializers.SerializerMethodField()
    evaluatee_email = serializers.CharField(
        source='evaluatee_id.email', read_only=True
    )
    evaluatee_name = serializers.SerializerMethodField()
    form_title = serializers.CharField(source='form_id.title', read_only=True)
    form_status = serializers.CharField(source='form_id.status', read_only=True)
    is_closed = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationAssignment
        fields = [
            'id', 'evaluator_id', 'evaluator_email', 'evaluator_name',
            'evaluatee_id', 'evaluatee_email', 'evaluatee_name',
            'form_id', 'form_title', 'form_status',
            'is_closed', 'status',
            'submitted_at', 'total_score',
        ]
        read_only_fields = [
            'id', 'status', 'submitted_at', 'total_score',
            'form_status', 'is_closed',
        ]

    def get_evaluator_name(self, obj):
        user = obj.evaluator_id
        if user:
            full_name = f"{user.first_name} {user.last_name}".strip()
            return full_name if full_name else user.email
        return None

    def get_evaluatee_name(self, obj):
        user = obj.evaluatee_id
        if user:
            full_name = f"{user.first_name} {user.last_name}".strip()
            return full_name if full_name else user.email
        return None

    def get_is_closed(self, obj):
        form = getattr(obj, 'form_id', None)
        if not form:
            return True
        return bool(
            form.status != EvaluationForm.Status.ACTIVE or form.is_deleted
        )


class ResponseSerializer(serializers.ModelSerializer):
    """Serializer for Response model"""
    question_text = serializers.CharField(
        source='question_id.text', read_only=True
    )

    class Meta:
        model = Response
        fields = [
            'id', 'assignment_id', 'question_id',
            'question_text', 'score_value', 'text',
        ]
        read_only_fields = ['id']


class AnswerSerializer(serializers.Serializer):
    question_id = serializers.IntegerField(min_value=1)
    score_value = FiniteFloatField(
        required=False, allow_null=True, default=None
    )
    text = serializers.CharField(
        required=False, allow_null=True, allow_blank=True, default=''
    )


class AnswerBatchSerializer(serializers.Serializer):
    responses = AnswerSerializer(many=True)

    def validate_responses(self, answers):
        ids = [answer['question_id'] for answer in answers]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError(
                'Each question may appear only once.'
            )
        return answers


class QuestionBatchSerializer(serializers.Serializer):
    form_id = serializers.IntegerField(min_value=1, max_value=2147483647)
    questions = QuestionCreateSerializer(many=True)
