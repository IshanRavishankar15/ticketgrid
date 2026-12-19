from django.db.models import Q
from django.http import Http404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from organizations.models import MembershipRole
from organizations.views import organization_membership

from .models import Ticket, TicketCategory
from .serializers import (
    TicketCategorySerializer,
    TicketCreateSerializer,
    TicketSerializer,
)
from .services import apply_ticket_update, can_manage_tickets, require_ticket_manager


class TicketCollectionView(APIView):
    paginator_class = PageNumberPagination

    def get(self, request, slug):
        membership = organization_membership(request, slug)
        queryset = Ticket.objects.filter(
            organization=membership.organization, archived_at__isnull=True
        ).select_related("requester", "assignee", "category", "team")
        if membership.role == MembershipRole.REQUESTER:
            queryset = queryset.filter(requester=request.user)
        status_filter = request.query_params.get("status")
        priority_filter = request.query_params.get("priority")
        assignee = request.query_params.get("assignee")
        search = request.query_params.get("search", "").strip()
        ordering = request.query_params.get("ordering", "-updated_at")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        if priority_filter:
            queryset = queryset.filter(priority=priority_filter)
        if assignee == "unassigned":
            queryset = queryset.filter(assignee__isnull=True)
        elif assignee == "me":
            queryset = queryset.filter(assignee=request.user)
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(pk__icontains=search)
                | Q(requester__email__icontains=search)
            )
        if ordering.lstrip("-") not in {
            "updated_at",
            "created_at",
            "priority",
            "status",
            "title",
        }:
            ordering = "-updated_at"
        paginator = self.paginator_class()
        page = paginator.paginate_queryset(
            queryset.order_by(ordering), request, view=self
        )
        return paginator.get_paginated_response(TicketSerializer(page, many=True).data)

    def post(self, request, slug):
        membership = organization_membership(request, slug)
        serializer = TicketCreateSerializer(
            data=request.data, context={"organization": membership.organization}
        )
        serializer.is_valid(raise_exception=True)
        ticket = serializer.save(
            organization=membership.organization, requester=request.user
        )
        return Response(TicketSerializer(ticket).data, status=status.HTTP_201_CREATED)


class TicketDetailView(APIView):
    def get_ticket(self, request, slug, ticket_id):
        membership = organization_membership(request, slug)
        ticket = (
            Ticket.objects.filter(
                organization=membership.organization,
                pk=ticket_id,
                archived_at__isnull=True,
            )
            .select_related("requester", "assignee", "category", "team")
            .first()
        )
        if ticket is None or (
            membership.role == MembershipRole.REQUESTER
            and ticket.requester_id != request.user.id
        ):
            raise Http404("Ticket not found.")
        return membership, ticket

    def get(self, request, slug, ticket_id):
        _membership, ticket = self.get_ticket(request, slug, ticket_id)
        return Response(TicketSerializer(ticket).data)

    def patch(self, request, slug, ticket_id):
        membership, ticket = self.get_ticket(request, slug, ticket_id)
        if not can_manage_tickets(membership):
            raise PermissionDenied("Support team access is required to manage tickets.")
        serializer = TicketSerializer(
            ticket,
            data=request.data,
            partial=True,
            context={"organization": membership.organization},
        )
        serializer.is_valid(raise_exception=True)
        ticket = apply_ticket_update(ticket, serializer.validated_data)
        return Response(TicketSerializer(ticket).data)

    def delete(self, request, slug, ticket_id):
        membership, ticket = self.get_ticket(request, slug, ticket_id)
        require_ticket_manager(membership)
        ticket.archived_at = timezone.now()
        ticket.save(update_fields=["archived_at", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class CategoryCollectionView(APIView):
    def get(self, request, slug):
        membership = organization_membership(request, slug)
        queryset = TicketCategory.objects.filter(
            organization=membership.organization, is_active=True
        )
        return Response(
            TicketCategorySerializer(
                queryset, many=True, context={"organization": membership.organization}
            ).data
        )

    def post(self, request, slug):
        membership = organization_membership(request, slug)
        require_ticket_manager(membership)
        serializer = TicketCategorySerializer(
            data=request.data, context={"organization": membership.organization}
        )
        serializer.is_valid(raise_exception=True)
        category = serializer.save(organization=membership.organization)
        return Response(
            TicketCategorySerializer(
                category, context={"organization": membership.organization}
            ).data,
            status=status.HTTP_201_CREATED,
        )


class CategoryDetailView(APIView):
    def patch(self, request, slug, category_id):
        membership = organization_membership(request, slug)
        require_ticket_manager(membership)
        category = TicketCategory.objects.filter(
            organization=membership.organization, pk=category_id
        ).first()
        if category is None:
            raise Http404("Category not found.")
        serializer = TicketCategorySerializer(
            category,
            data=request.data,
            partial=True,
            context={"organization": membership.organization},
        )
        serializer.is_valid(raise_exception=True)
        category = serializer.save()
        return Response(
            TicketCategorySerializer(
                category, context={"organization": membership.organization}
            ).data
        )
