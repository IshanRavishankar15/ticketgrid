from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from organizations.models import MembershipRole

from .models import (
    DEFAULT_TRANSITION_ROLES,
    DEFAULT_TRANSITIONS,
    Ticket,
    TicketActivity,
    TicketStatus,
    WorkflowTransition,
)

SUPPORT_ROLES = {
    MembershipRole.AGENT,
    MembershipRole.TEAM_LEAD,
    MembershipRole.ORG_ADMIN,
}


def can_manage_tickets(membership):
    return membership.role in SUPPORT_ROLES


def apply_ticket_update(ticket, validated_data, *, actor):
    changes = {}
    for field, value in validated_data.items():
        if field == "expected_version":
            continue
        old_value = (
            getattr(ticket, f"{field}_id", None)
            if field in {"assignee", "category", "team"}
            else getattr(ticket, field)
        )
        new_value = (
            value.pk
            if field in {"assignee", "category", "team"} and value is not None
            else value
        )
        if old_value != new_value:
            changes[field] = {"from": old_value, "to": new_value}
    if "status" in validated_data and validated_data["status"] != ticket.status:
        if validated_data["status"] == TicketStatus.RESOLVED:
            ticket.resolved_at = timezone.now()
        elif ticket.status == TicketStatus.RESOLVED:
            ticket.resolved_at = None
        if validated_data["status"] in {TicketStatus.RESOLVED, TicketStatus.CLOSED}:
            from .sla import mark_resolution_completed

            mark_resolution_completed(ticket)
    for field, value in validated_data.items():
        if field == "expected_version":
            continue
        setattr(ticket, field, value)
    if "priority" in changes:
        from .sla import update_ticket_sla_priority

        update_ticket_sla_priority(ticket)
    ticket.version += 1
    ticket.save()
    TicketActivity.objects.create(
        ticket=ticket,
        actor=actor,
        action="transitioned" if "status" in changes else "updated",
        changes=changes,
    )
    publish_ticket_event(ticket)
    return ticket


def record_ticket_creation(ticket, actor):
    from .sla import initialize_ticket_sla

    initialize_ticket_sla(ticket)
    TicketActivity.objects.create(
        ticket=ticket,
        actor=actor,
        action="created",
        changes={"status": {"to": ticket.status}},
    )
    publish_ticket_event(ticket, "ticket.created")


def publish_ticket_event(ticket, event="ticket.updated"):
    def send():
        layer = get_channel_layer()
        if layer:
            async_to_sync(layer.group_send)(
                f"ticket.{ticket.organization_id}.{ticket.id}",
                {"type": "ticket.event", "event": event},
            )

    transaction.on_commit(send)


def seed_workflow_transitions(organization):
    for from_status, to_statuses in DEFAULT_TRANSITIONS.items():
        WorkflowTransition.objects.bulk_create(
            [
                WorkflowTransition(
                    organization=organization,
                    from_status=from_status,
                    to_status=to_status,
                    allowed_roles=list(DEFAULT_TRANSITION_ROLES),
                )
                for to_status in to_statuses
            ],
            ignore_conflicts=True,
        )


@transaction.atomic
def claim_ticket(*, ticket_id, organization, actor):
    ticket = (
        Ticket.objects.select_for_update()
        .filter(pk=ticket_id, organization=organization, archived_at__isnull=True)
        .first()
    )
    if ticket is None:
        return None, "not_found"
    if ticket.assignee_id is not None:
        if ticket.assignee_id == actor.id:
            return ticket, None
        return ticket, "already_claimed"
    old_status = ticket.status
    transition = None
    if ticket.status == TicketStatus.NEW:
        actor_membership = actor.memberships.get(
            organization=organization, is_active=True
        )
        transition = WorkflowTransition.objects.filter(
            organization=organization,
            from_status=TicketStatus.NEW,
            to_status=TicketStatus.IN_PROGRESS,
            allowed_roles__contains=[actor_membership.role],
        ).first()
    ticket.assignee = actor
    if transition:
        ticket.status = TicketStatus.IN_PROGRESS
    ticket.version += 1
    ticket.save(update_fields=["assignee", "status", "version", "updated_at"])
    TicketActivity.objects.create(
        ticket=ticket,
        actor=actor,
        action="claimed",
        changes={
            "assignee": {"from": None, "to": actor.id},
            **(
                {"status": {"from": old_status, "to": ticket.status}}
                if transition
                else {}
            ),
        },
    )
    publish_ticket_event(ticket)
    return ticket, None


def require_ticket_manager(membership):
    if not can_manage_tickets(membership):
        raise PermissionDenied("Support team access is required to manage tickets.")
