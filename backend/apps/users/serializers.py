from rest_framework import serializers
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from .models import User
from apps.organizations.models import OrganizationRole
from django.db import transaction
from .avatars import prepare_avatar, delete_avatar


class UserSerializer(serializers.ModelSerializer):
    """Serializer for User model - handles reading user data"""
    
    memberships = serializers.SerializerMethodField()
    
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name',
            'display_picture', 'is_active', 'date_joined', 'memberships'
        ]
        read_only_fields = ['id', 'date_joined', 'display_picture']
        
    def membership_roles(self, obj):
        return obj.organization_roles.filter(
            is_active=True, organization__is_active=True,
        ).select_related('organization')

    def get_memberships(self, obj):
        """
        Returns the organizations this user belongs to, determined by OrganizationRole.
        Membership rows are supplementary — they provide position/unit data only.
        """
        try:
            active_org_roles = list(self.membership_roles(obj))
        except Exception:
            return []

        if not active_org_roles:
            return []

        org_ids = [org_role.organization_id for org_role in active_org_roles]
        prefetched_memberships = getattr(obj, '_prefetched_tenant_memberships', None)
        if prefetched_memberships is not None:
            allowed_org_ids = set(org_ids)
            raw_memberships = [
                m for m in prefetched_memberships
                if m.unit_id and m.unit_id.organization_id_id in allowed_org_ids
            ]
        else:
            raw_memberships = list(
                obj.memberships.filter(
                    unit_id__organization_id_id__in=org_ids,
                    is_active=True,
                ).select_related('unit_id', 'position_id')
            )

        memberships_by_org = {}
        for m in raw_memberships:
            memberships_by_org.setdefault(m.unit_id.organization_id_id, []).append(m)

        result = []
        for org_role in active_org_roles:
            org = org_role.organization
            org_memberships = memberships_by_org.get(org.id, [])

            if org_memberships:
                # One entry per position/unit the user holds in this org
                for m in org_memberships:
                    result.append({
                        'id': m.id,
                        'organization_id': org.id,
                        'organization_name': org.name,
                        'organization_email': org.email,
                        'unit_id': m.unit_id.id if m.unit_id else None,
                        'unit_name': m.unit_id.name if m.unit_id else None,
                        'position_id': m.position_id.id if m.position_id else None,
                        'position_name': m.position_id.name if m.position_id else None,
                        'position_rank': m.position_id.rank if m.position_id else None,
                        'role': org_role.role,
                        'is_active': True,
                    })
            else:
                # User has an org role but no positional membership yet
                result.append({
                    'id': None,
                    'organization_id': org.id,
                    'organization_name': org.name,
                    'organization_email': org.email,
                    'unit_id': None,
                    'unit_name': None,
                    'position_id': None,
                    'position_name': None,
                    'position_rank': None,
                    'role': org_role.role,
                    'is_active': True,
                })

        return result


class TenantUserSerializer(UserSerializer):
    """Limit managed-user memberships to the selected organization."""

    def membership_roles(self, obj):
        request = self.context.get('request')
        org_id = request.headers.get('X-Organization-Id', '') if request else ''
        if not str(org_id).isascii() or not str(org_id).isdigit():
            return []
        parsed_org_id = int(org_id)
        prefetched = getattr(obj, '_prefetched_tenant_roles', None)
        if prefetched is not None and all(
            r.organization_id == parsed_org_id for r in prefetched
        ):
            return prefetched
        return super().membership_roles(obj).filter(organization_id=parsed_org_id)


class UserCreateSerializer(serializers.ModelSerializer):
    """Serializer for admin to create new users"""
    password = serializers.CharField(write_only=True, min_length=8)
    
    class Meta:
        model = User
        fields = [
            'username', 'email', 'first_name', 'last_name',
            'password'
        ]
        read_only_fields = ['username']
        
    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value
    
    def validate_password(self, value):
        user = self.instance
        if user is None:
            user = User(
                username=self.initial_data.get('username') or '',
                email=self.initial_data.get('email') or '',
                first_name=self.initial_data.get('first_name') or '',
                last_name=self.initial_data.get('last_name') or '',
            )
        try:
            validate_password(value, user=user)
        except DjangoValidationError as e:
            raise serializers.ValidationError(list(e.messages))
        return value

    def create(self, validated_data):
        import uuid
        password = validated_data.pop('password')
        # Auto-generate a unique username
        validated_data['username'] = uuid.uuid4().hex[:30] 
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class LoginSerializer(serializers.Serializer):
    """Serializer for login requests"""
    email = serializers.EmailField()
    password = serializers.CharField()
    
    def validate(self, attrs):
        email = attrs.get('email')
        password = attrs.get('password')
        
        if email and password:
            # Authenticate using email as username
            user = authenticate(username=email, password=password)

            if user:
                if not user.is_active:
                    raise serializers.ValidationError('Invalid email or password') # Prevent user enumeration
                attrs['user'] = user
                return attrs
            
            # Generic error message
            raise serializers.ValidationError('Invalid email or password')
        else:
            raise serializers.ValidationError('Email and password are required')


class PasswordResetSerializer(serializers.Serializer):
    """Serializer for password resets by Admins"""
    password = serializers.CharField(write_only=True, min_length=8)

    def validate_password(self, value):
        try:
            validate_password(value, user=self.instance)
        except DjangoValidationError as e:
            raise serializers.ValidationError(list(e.messages))
        return value
    
    def update(self, instance, validated_data):
        instance.set_password(validated_data['password'])
        instance.save()
        return instance


class UserProfileUpdateSerializer(serializers.ModelSerializer):
    """Serializer for regular users to update their own profile"""
    # Decode with a bounded validator rather than trusting the MIME type.
    display_picture = serializers.FileField(required=False, allow_null=True)

    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'display_picture']

    def validate_display_picture(self, value):
        return prepare_avatar(value) if value is not None else None

    def update(self, instance, validated_data):
        replacing = 'display_picture' in validated_data
        storage = instance.display_picture.storage
        # Serialize replacements for one user so concurrent saves cannot orphan
        # an intermediate avatar. Cleanup runs only after the database commits.
        with transaction.atomic():
            locked = User.objects.select_for_update().get(pk=instance.pk)
            old_name = locked.display_picture.name
            try:
                user = super().update(locked, validated_data)
            except Exception:
                new_picture = locked.display_picture
                if (replacing and new_picture._committed
                        and new_picture.name != old_name):
                    delete_avatar(storage, new_picture.name)
                raise
            if replacing and old_name and old_name != user.display_picture.name:
                transaction.on_commit(lambda: delete_avatar(storage, old_name))
        return user
