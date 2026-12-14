from rest_framework import permissions

class IsAdmin(permissions.BasePermission):
    """
    Custom permission to only allow Admins to access the view.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.is_staff or request.user.is_superuser:
            return True

        # Fast-path: check active organization header first and cache the
        # result on the request so UserViewSet.get_queryset() avoids a second
        # OrganizationRole lookup on the same request.
        headers = getattr(request, 'headers', None)
        raw_org = headers.get('X-Organization-Id', '') if headers else ''
        try:
            org_id = int(raw_org)
        except (ValueError, TypeError):
            org_id = None

        if org_id is not None and org_id > 0:
            cache = getattr(request, '_verified_admin_orgs', None)
            if cache is None:
                cache = {}
                request._verified_admin_orgs = cache
            if org_id not in cache:
                cache[org_id] = request.user.organization_roles.filter(
                    organization_id=org_id,
                    is_active=True,
                    organization__is_active=True,
                    role__iexact='admin',
                ).exists()
            if cache[org_id]:
                return True

        # Fall back to checking if the user has an 'Admin' role in ANY active
        # organization so cross-tenant requests still resolve to an empty set.
        return request.user.organization_roles.filter(
            is_active=True,
            organization__is_active=True,
            role__iexact='admin',
        ).exists()


class IsPlatformAdministrator(permissions.BasePermission):
    """Global account changes require a platform superuser."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)
