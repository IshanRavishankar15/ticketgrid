import json

from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse, Http404
from django.utils import timezone
from django.utils.text import get_valid_filename
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from organizations.models import MembershipRole
from organizations.views import organization_membership

from .models import (
    Notification,
    SLAPolicy,
    Ticket,
    TicketActivity,
    TicketAttachment,
    TicketCategory,
    WorkflowTransition,
)
from .serializers import (
    NotificationSerializer,
    SLAPolicySerializer,
    SLASettingsSerializer,
    TicketActivitySerializer,
    TicketCategorySerializer,
    TicketCommentSerializer,
    TicketCreateSerializer,
    TicketSerializer,
    WorkflowTransitionSerializer,
    WorkflowUpdateSerializer,
)
from .services import (
    apply_ticket_update,
    can_manage_tickets,
    claim_ticket,
    publish_ticket_event,
    record_ticket_creation,
    require_ticket_manager,
)


class TicketCollectionView(APIView):
    paginator_class = PageNumberPagination

    def get(self, request, slug):
        membership = organization_membership(request, slug)
        queryset = Ticket.objects.filter(
            organization=membership.organization, archived_at__isnull=True
        ).select_related("requester", "assignee", "category", "team", "sla")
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

    @transaction.atomic
    def post(self, request, slug):
        membership = organization_membership(request, slug)
        serializer = TicketCreateSerializer(
            data=request.data, context={"organization": membership.organization}
        )
        serializer.is_valid(raise_exception=True)
        ticket = serializer.save(
            organization=membership.organization, requester=request.user
        )
        record_ticket_creation(ticket, request.user)
        return Response(TicketSerializer(ticket).data, status=status.HTTP_201_CREATED)


class TicketAnalyticsView(APIView):
    def get(self, request, slug):
        membership = organization_membership(request, slug)
        tickets = Ticket.objects.filter(
            organization=membership.organization, archived_at__isnull=True
        )
        if membership.role == MembershipRole.REQUESTER:
            tickets = tickets.filter(requester=request.user)
        statuses = {
            row["status"]: row["count"]
            for row in tickets.values("status").annotate(count=Count("id"))
        }
        priorities = {
            row["priority"]: row["count"]
            for row in tickets.values("priority").annotate(count=Count("id"))
        }
        active = tickets.exclude(status__in=["resolved", "closed"])
        workload = []
        if membership.role != MembershipRole.REQUESTER:
            workload = list(
                active.filter(assignee__isnull=False)
                .values("assignee__display_name")
                .annotate(count=Count("id"))
                .order_by("-count", "assignee__display_name")[:8]
            )
        sla_states = tickets.filter(sla__isnull=False)
        sla_total = sla_states.count()
        sla_met = sla_states.filter(
            sla__resolution_completed_at__isnull=False,
            sla__resolution_breached_at__isnull=True,
        ).count()
        resolution_pairs = tickets.filter(resolved_at__isnull=False).values_list(
            "created_at", "resolved_at"
        )
        durations = [
            (resolved - created).total_seconds()
            for created, resolved in resolution_pairs
        ]
        return Response(
            {
                "total": tickets.count(),
                "active": active.count(),
                "unassigned": active.filter(assignee__isnull=True).count(),
                "statuses": statuses,
                "priorities": priorities,
                "workload": workload,
                "sla_compliance": round((sla_met / sla_total) * 100)
                if sla_total
                else None,
                "average_resolution_hours": round(
                    sum(durations) / len(durations) / 3600, 1
                )
                if durations
                else None,
            }
        )


class TicketDetailView(APIView):
    def get_ticket(self, request, slug, ticket_id):
        membership = organization_membership(request, slug)
        ticket = (
            Ticket.objects.filter(
                organization=membership.organization,
                pk=ticket_id,
                archived_at__isnull=True,
            )
            .select_related("requester", "assignee", "category", "team", "sla")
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
        membership = organization_membership(request, slug)
        if not can_manage_tickets(membership):
            raise PermissionDenied("Support team access is required to manage tickets.")
        expected_version = request.data.get("expected_version")
        if expected_version is None:
            return Response(
                {"detail": "expected_version is required for ticket updates."},
                status=428,
            )
        try:
            expected_version = int(expected_version)
        except (TypeError, ValueError):
            return Response(
                {"detail": "expected_version must be an integer."}, status=400
            )
        with transaction.atomic():
            ticket = (
                Ticket.objects.select_for_update()
                .filter(
                    organization=membership.organization,
                    pk=ticket_id,
                    archived_at__isnull=True,
                )
                .first()
            )
            if ticket is None:
                raise Http404("Ticket not found.")
            if ticket.version != expected_version:
                return Response(
                    {
                        "detail": "This ticket changed since you loaded it. Refresh and try again.",
                        "current_version": ticket.version,
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            serializer = TicketSerializer(
                ticket,
                data=request.data,
                partial=True,
                context={
                    "organization": membership.organization,
                    "membership": membership,
                },
            )
            serializer.is_valid(raise_exception=True)
            validated_data = dict(serializer.validated_data)
            validated_data.pop("expected_version", None)
            ticket = apply_ticket_update(ticket, validated_data, actor=request.user)
        return Response(TicketSerializer(ticket).data)

    def delete(self, request, slug, ticket_id):
        membership = organization_membership(request, slug)
        require_ticket_manager(membership)
        expected_version = request.data.get("expected_version")
        if expected_version is None:
            return Response(
                {"detail": "expected_version is required to archive a ticket."},
                status=428,
            )
        try:
            expected_version = int(expected_version)
        except (TypeError, ValueError):
            return Response(
                {"detail": "expected_version must be an integer."}, status=400
            )
        with transaction.atomic():
            ticket = (
                Ticket.objects.select_for_update()
                .filter(
                    organization=membership.organization,
                    pk=ticket_id,
                    archived_at__isnull=True,
                )
                .first()
            )
            if ticket is None:
                raise Http404("Ticket not found.")
            if ticket.version != expected_version:
                return Response(
                    {
                        "detail": "This ticket changed since you loaded it. Refresh and try again.",
                        "current_version": ticket.version,
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            ticket.archived_at = timezone.now()
            ticket.version += 1
            ticket.save(update_fields=["archived_at", "version", "updated_at"])
            TicketActivity.objects.create(
                ticket=ticket,
                actor=request.user,
                action="archived",
                changes={"archived_at": {"to": ticket.archived_at.isoformat()}},
            )
            publish_ticket_event(ticket, "ticket.archived")
        return Response(status=status.HTTP_204_NO_CONTENT)


class TicketClaimView(APIView):
    def post(self, request, slug, ticket_id):
        membership = organization_membership(request, slug)
        require_ticket_manager(membership)
        ticket, error = claim_ticket(
            ticket_id=ticket_id,
            organization=membership.organization,
            actor=request.user,
        )
        if error == "not_found":
            raise Http404("Ticket not found.")
        if error == "already_claimed":
            return Response(
                {
                    "detail": "This ticket has already been claimed.",
                    "assignee": ticket.assignee_id,
                    "version": ticket.version,
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(TicketSerializer(ticket).data)


class TicketActivityView(APIView):
    def get(self, request, slug, ticket_id):
        membership, ticket = TicketDetailView().get_ticket(request, slug, ticket_id)
        activities = ticket.activities.select_related("actor").all()
        if membership.role == MembershipRole.REQUESTER:
            activities = activities.exclude(action="internal_note")
        return Response(TicketActivitySerializer(activities, many=True).data)


class TicketCommentView(APIView):
    def get(self, request, slug, ticket_id):
        membership, ticket = TicketDetailView().get_ticket(request, slug, ticket_id)
        comments = ticket.comments.select_related("author").prefetch_related(
            "attachments", "mentions"
        )
        if membership.role == MembershipRole.REQUESTER:
            comments = comments.filter(is_internal=False)
        return Response(
            TicketCommentSerializer(
                comments, many=True, context={"request": request, "slug": slug}
            ).data
        )

    @transaction.atomic
    def post(self, request, slug, ticket_id):
        membership, ticket = TicketDetailView().get_ticket(request, slug, ticket_id)
        payload = request.data.copy()
        raw_mentions = payload.get("mentioned_user_ids")
        if isinstance(raw_mentions, str):
            try:
                payload.setlist("mentioned_user_ids", json.loads(raw_mentions))
            except (TypeError, ValueError):
                return Response(
                    {"mentioned_user_ids": "Mentions must be a list of member IDs."},
                    status=400,
                )
        serializer = TicketCommentSerializer(data=payload)
        serializer.is_valid(raise_exception=True)
        is_internal = serializer.validated_data.get("is_internal", False)
        if is_internal and membership.role == MembershipRole.REQUESTER:
            raise PermissionDenied("Only support members can add internal notes.")
        uploads = request.FILES.getlist("attachments")
        if len(uploads) > 5:
            return Response(
                {"attachments": "Upload up to five files per comment."}, status=400
            )
        allowed_types = {"application/pdf", "text/plain", "image/png", "image/jpeg"}
        for upload in uploads:
            if not isinstance(upload, UploadedFile) or upload.size > 10 * 1024 * 1024:
                return Response(
                    {"attachments": "Each attachment must be 10 MB or smaller."},
                    status=400,
                )
            if upload.content_type not in allowed_types:
                return Response(
                    {"attachments": "Use PDF, plain text, PNG, or JPEG files."},
                    status=400,
                )
        mentioned_ids = serializer.validated_data.pop("mentioned_user_ids", [])
        from organizations.models import Membership

        mentioned = list(
            Membership.objects.filter(
                organization=membership.organization,
                is_active=True,
                user_id__in=set(mentioned_ids),
            ).select_related("user")
        )
        if len({item.user_id for item in mentioned}) != len(set(mentioned_ids)):
            return Response(
                {
                    "mentioned_user_ids": "Mentions must be active members of this workspace."
                },
                status=400,
            )
        if is_internal and any(
            item.role == MembershipRole.REQUESTER for item in mentioned
        ):
            return Response(
                {
                    "mentioned_user_ids": "Internal notes can mention support members only."
                },
                status=400,
            )
        comment = serializer.save(
            ticket=ticket, author=request.user, is_internal=is_internal
        )
        if not is_internal and membership.role != MembershipRole.REQUESTER:
            from .sla import mark_first_response

            mark_first_response(ticket)
        comment.mentions.set([item.user for item in mentioned])
        for upload in uploads:
            filename = get_valid_filename(upload.name)[:255]
            TicketAttachment.objects.create(
                comment=comment,
                file=upload,
                original_name=filename,
                content_type=upload.content_type,
                size=upload.size,
            )
        TicketActivity.objects.create(
            ticket=ticket,
            actor=request.user,
            action="internal_note" if is_internal else "commented",
            changes={"comment_id": comment.id},
        )
        recipients = {
            item.user_id for item in mentioned if item.user_id != request.user.id
        }
        if ticket.requester_id != request.user.id and not is_internal:
            recipients.add(ticket.requester_id)
        if ticket.assignee_id and ticket.assignee_id != request.user.id:
            recipients.add(ticket.assignee_id)
        for recipient_id in recipients:
            Notification.objects.create(
                organization=membership.organization,
                recipient_id=recipient_id,
                ticket=ticket,
                comment=comment,
                kind="mention"
                if recipient_id in {item.user_id for item in mentioned}
                else "comment",
                message=f"{request.user.display_name} {'added an internal note' if is_internal else 'commented'} on {ticket}",
            )
        publish_ticket_event(ticket, "ticket.comment")
        return Response(
            TicketCommentSerializer(
                comment, context={"request": request, "slug": slug}
            ).data,
            status=201,
        )


class NotificationCollectionView(APIView):
    def get(self, request, slug):
        membership = organization_membership(request, slug)
        notifications = Notification.objects.filter(
            organization=membership.organization, recipient=request.user
        ).select_related("ticket")[:50]
        return Response(NotificationSerializer(notifications, many=True).data)


class TicketAttachmentDownloadView(APIView):
    def get(self, request, slug, attachment_id):
        membership = organization_membership(request, slug)
        attachment = (
            TicketAttachment.objects.select_related(
                "comment__ticket", "comment__ticket__organization"
            )
            .filter(
                pk=attachment_id,
                comment__ticket__organization=membership.organization,
                comment__ticket__archived_at__isnull=True,
            )
            .first()
        )
        if attachment is None or (
            membership.role == MembershipRole.REQUESTER
            and (
                attachment.comment.is_internal
                or attachment.comment.ticket.requester_id != request.user.id
            )
        ):
            raise Http404("Attachment not found.")
        response = FileResponse(
            attachment.file.open("rb"),
            as_attachment=True,
            filename=attachment.original_name,
        )
        response["Content-Type"] = attachment.content_type
        response["X-Content-Type-Options"] = "nosniff"
        return response


class NotificationReadView(APIView):
    def post(self, request, slug, notification_id):
        membership = organization_membership(request, slug)
        notification = Notification.objects.filter(
            organization=membership.organization,
            recipient=request.user,
            pk=notification_id,
        ).first()
        if notification is None:
            raise Http404("Notification not found.")
        if notification.read_at is None:
            notification.read_at = timezone.now()
            notification.save(update_fields=["read_at"])
        return Response(NotificationSerializer(notification).data)


class WorkflowView(APIView):
    def get(self, request, slug):
        membership = organization_membership(request, slug)
        rules = WorkflowTransition.objects.filter(organization=membership.organization)
        return Response(WorkflowTransitionSerializer(rules, many=True).data)

    @transaction.atomic
    def put(self, request, slug):
        membership = organization_membership(request, slug)
        if membership.role != MembershipRole.ORG_ADMIN:
            raise PermissionDenied("Organization admin access is required.")
        serializer = WorkflowUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        from organizations.models import Organization

        Organization.objects.select_for_update().get(pk=membership.organization_id)
        membership.refresh_from_db(fields=["role", "is_active"])
        if not membership.is_active or membership.role != MembershipRole.ORG_ADMIN:
            raise PermissionDenied("Organization admin access is required.")
        WorkflowTransition.objects.filter(organization=membership.organization).delete()
        rules = [
            WorkflowTransition(organization=membership.organization, **item)
            for item in serializer.validated_data["transitions"]
        ]
        WorkflowTransition.objects.bulk_create(rules)
        return Response(WorkflowTransitionSerializer(rules, many=True).data)


class SLASettingsView(APIView):
    def get(self, request, slug):
        membership = organization_membership(request, slug)
        policies = SLAPolicy.objects.filter(organization=membership.organization)
        return Response(SLAPolicySerializer(policies, many=True).data)

    @transaction.atomic
    def put(self, request, slug):
        membership = organization_membership(request, slug)
        if membership.role != MembershipRole.ORG_ADMIN:
            raise PermissionDenied("Organization admin access is required.")
        from organizations.models import Organization

        Organization.objects.select_for_update().get(pk=membership.organization_id)
        membership.refresh_from_db(fields=["role", "is_active"])
        if not membership.is_active or membership.role != MembershipRole.ORG_ADMIN:
            raise PermissionDenied("Organization admin access is required.")
        serializer = SLASettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        policies = []
        for item in serializer.validated_data["policies"]:
            policy, _created = SLAPolicy.objects.update_or_create(
                organization=membership.organization,
                priority=item["priority"],
                defaults={
                    "response_minutes": item["response_minutes"],
                    "resolution_minutes": item["resolution_minutes"],
                    "is_enabled": item["is_enabled"],
                },
            )
            policies.append(policy)
        return Response(SLAPolicySerializer(policies, many=True).data)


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
