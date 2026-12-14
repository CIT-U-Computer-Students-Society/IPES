from rest_framework import status, viewsets
from rest_framework.decorators import action, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from django.contrib.auth import login, logout
from django.db.models import Prefetch
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from botocore.exceptions import BotoCoreError, ClientError

from apps.audit.utils import log_action, AuditActions

from .models import User
from .serializers import (
    UserSerializer,
    TenantUserSerializer,
    UserCreateSerializer,
    LoginSerializer,
    PasswordResetSerializer,
    UserProfileUpdateSerializer
)

from .permissions import IsAdmin, IsPlatformAdministrator

@method_decorator([csrf_protect, never_cache], name='dispatch')
class AuthViewSet(viewsets.ViewSet):
    """ViewSet for authentication endpoints"""
    permission_classes = [AllowAny]

    @action(detail=False, methods=['get'], url_path='csrf')
    def csrf(self, request):
        # Return a masked token for SPAs on a different origin, where the API's
        # host-only HttpOnly cookie cannot be read by frontend JavaScript.
        return Response({'csrfToken': get_token(request)})

    @action(detail=False, methods=['post'], url_path='login', permission_classes=[AllowAny])
    def login(self, request):
        """Handle user login"""
        serializer = LoginSerializer(data=request.data)

        if not serializer.is_valid():
            # Return validation errors with more detail
            return Response(
                {
                    'message': 'Login failed',
                    'errors': serializer.errors
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        user = serializer.validated_data['user']
        login(request, user)

        # Log successful login
        log_action(user, AuditActions.USER_LOGIN, request)

        return Response({
            'user': UserSerializer(user).data,
            'message': 'Login successful'
        })

    @action(detail=False, methods=['post'], url_path='logout', permission_classes=[AllowAny])
    def logout(self, request):
        """Handle user logout"""
        # Get user before logout for logging
        user = request.user if request.user.is_authenticated else None
        logout(request)

        # Log logout if user was authenticated
        if user:
            log_action(user, AuditActions.USER_LOGOUT, request)

        return Response({'message': 'Logout successful'})
        
    @action(detail=False, methods=['post'], url_path='register', permission_classes=[AllowAny])
    def register(self, request):
        """Handle public user registration"""
        serializer = UserCreateSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(
                {
                    'message': 'Registration failed',
                    'errors': serializer.errors
                },
                status=status.HTTP_400_BAD_REQUEST
            )
            
        user = serializer.save()
        
        # Log successful registration
        log_action(user, AuditActions.USER_CREATED, request, user_email=user.email)
        
        # Log them in automatically
        login(request, user)
        log_action(user, AuditActions.USER_LOGIN, request)
        
        return Response({
            'user': UserSerializer(user).data,
            'message': 'Registration successful'
        }, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get', 'put', 'patch'], url_path='me', permission_classes=[IsAuthenticated])
    def me(self, request):
        """Get or update current authenticated user"""
        user = request.user

        if request.method == 'GET':
            return Response(UserSerializer(user).data)

        serializer = UserProfileUpdateSerializer(user, data=request.data, partial=True)
        if serializer.is_valid():
            try:
                user = serializer.save()
            except (BotoCoreError, ClientError):
                return Response(
                    {'detail': 'Picture storage is unavailable. Please retry.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            log_action(user, AuditActions.USER_UPDATED, request)
            return Response(UserSerializer(user).data)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserViewSet(viewsets.ModelViewSet):
    """ViewSet for User CRUD operations - Admin only"""
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated, IsAdmin]
    
    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy', 'set_password'):
            return [IsAuthenticated(), IsPlatformAdministrator()]
        return super().get_permissions()

    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        return TenantUserSerializer
    
    def get_queryset(self):
        """Scope user details and signed avatars to the active organization."""
        try:
            org_id = int(self.request.headers.get('X-Organization-Id', ''))
        except (ValueError, TypeError):
            return User.objects.none()
        requested_org = self.request.query_params.get('organization_id')
        if requested_org and requested_org != str(org_id):
            return User.objects.none()
        actor = self.request.user
        if not (actor.is_staff or actor.is_superuser):
            cache = getattr(self.request, '_verified_admin_orgs', None)
            if cache is None:
                cache = {}
                self.request._verified_admin_orgs = cache
            if org_id not in cache:
                cache[org_id] = actor.organization_roles.filter(
                    organization_id=org_id,
                    role__iexact='admin',
                    is_active=True,
                    organization__is_active=True,
                ).exists()
            if not cache[org_id]:
                return User.objects.none()
        from apps.organizations.models import Membership, OrganizationRole

        tenant_roles = Prefetch(
            'organization_roles',
            queryset=OrganizationRole.objects.filter(
                organization_id=org_id,
                is_active=True,
                organization__is_active=True,
            ).select_related('organization'),
            to_attr='_prefetched_tenant_roles',
        )
        tenant_memberships = Prefetch(
            'memberships',
            queryset=Membership.objects.filter(
                unit_id__organization_id=org_id,
                is_active=True,
            ).select_related('unit_id', 'position_id'),
            to_attr='_prefetched_tenant_memberships',
        )
        return (
            User.objects.filter(
                organization_roles__organization_id=org_id,
                organization_roles__is_active=True,
                organization_roles__organization__is_active=True,
            )
            .prefetch_related(tenant_roles, tenant_memberships)
            .distinct()
            .order_by('id')
        )
    
    def perform_create(self, serializer):
        """Log user creation"""
        user = serializer.save()
        org_id = self.request.headers.get('X-Organization-Id')
        log_action(
            self.request.user,
            AuditActions.USER_CREATED,
            self.request,
            organization_id=org_id,
            user_email=user.email
        )

    def perform_update(self, serializer):
        """Log user updates"""
        user = serializer.save()
        org_id = self.request.headers.get('X-Organization-Id')
        log_action(
            self.request.user,
            AuditActions.USER_UPDATED,
            self.request,
            organization_id=org_id,
            user_email=user.email
        )

    def perform_destroy(self, instance):
        """Soft delete user atomically and cascade deactivation."""
        from django.db import transaction
        from django.db.models import F, Value
        from django.db.models.functions import Greatest
        from django.utils import timezone
        from rest_framework.exceptions import ValidationError
        from apps.evaluations.lifecycle import cancel_member_assignments
        from apps.organizations.models import Membership, OrganizationRole

        if instance.pk == self.request.user.pk:
            raise ValidationError({
                'error': 'You cannot deactivate your own account.',
            })

        with transaction.atomic():
            locked = User.objects.select_for_update().get(pk=instance.pk)
            if not locked.is_active:
                return
            locked.is_active = False
            locked.save(update_fields=['is_active'])

            OrganizationRole.objects.filter(
                user=locked,
                is_active=True,
            ).update(is_active=False)

            today = timezone.now().date()
            Membership.objects.filter(
                user_id=locked,
                is_active=True,
            ).update(
                is_active=False,
                date_end=Greatest(F('date_start'), Value(today)),
            )

            cancel_member_assignments([locked.pk])

            org_id = self.request.headers.get('X-Organization-Id')
            log_action(
                self.request.user,
                AuditActions.USER_DEACTIVATED,
                self.request,
                organization_id=org_id,
                user_email=locked.email,
            )
        
    @action(detail=True, methods=['post'], url_path='set-password')
    def set_password(self, request, pk=None):
        """Admin endpoint to forcefully reset a user's password"""
        user = self.get_object()
        serializer = PasswordResetSerializer(user, data=request.data)
        
        if serializer.is_valid():
            serializer.save()
            log_action(
                request.user, 
                AuditActions.USER_UPDATED, 
                request, 
                user_email=user.email,
                detail="Password reset by admin"
            )
            return Response({'status': 'password set'})
            
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
