"""Pagination classes with bounded client-selectable page sizes."""

from rest_framework.pagination import PageNumberPagination


class FlexiblePageNumberPagination(PageNumberPagination):
    """Default 20 items per page, allowing callers to request up to 200."""

    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 200
