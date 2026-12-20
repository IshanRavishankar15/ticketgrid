from datetime import timedelta

from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone

from organizations.models import Membership, MembershipRole

from .models import (
    DEFAULT_SLA_MINUTES,
    Notification,
    SLAEscalation,
    SLAPolicy,
    Ticket,
    TicketSLA,
    TicketStatus,
)
from .services import publish_ticket_event

TERMINAL_STATUSES = {TicketStatus.RESOLVED, TicketStatus.CLOSED}
ESCALATION_ROLES = {MembershipRole.TEAM_LEAD, MembershipRole.ORG_ADMIN}


def seed_sla_policies(organization):
    SLAPolicy.objects.bulk_create(
        [
            SLAPolicy(
                organization=organization,
                priority=priority,
                response_minutes=values[0],
                resolution_minutes=values[1],
            )
            for priority, values in DEFAULT_SLA_MINUTES.items()
        ],
        ignore_conflicts=True,
    )


def initialize_ticket_sla(ticket):
    policy = SLAPolicy.objects.filter(
        organization=ticket.organization,
        priority=ticket.priority,
        is_enabled=True,
    ).first()
    if policy is None:
        return TicketSLA.objects.create(ticket=ticket)
    return TicketSLA.objects.create(
        ticket=ticket,
        policy=policy,
        response_due_at=ticket.created_at + timedelta(minutes=policy.response_minutes),
        resolution_due_at=ticket.created_at
        + timedelta(minutes=policy.resolution_minutes),
    )


def update_ticket_sla_priority(ticket):
    state = TicketSLA.objects.select_for_update().filter(ticket=ticket).first()
    if state is None:
        return initialize_ticket_sla(ticket)
    if state.resolution_completed_at is not None:
        return state
    policy = SLAPolicy.objects.filter(
        organization=ticket.organization,
        priority=ticket.priority,
        is_enabled=True,
    ).first()
    state.policy = policy
    state.response_due_at = (
        ticket.created_at + timedelta(minutes=policy.response_minutes)
        if policy
        else None
    )
    state.resolution_due_at = (
        ticket.created_at + timedelta(minutes=policy.resolution_minutes)
        if policy
        else None
    )
    state.save(
        update_fields=["policy", "response_due_at", "resolution_due_at", "updated_at"]
    )
    return state


def mark_first_response(ticket, at=None):
    state = TicketSLA.objects.select_for_update().filter(ticket=ticket).first()
    if state and state.first_response_at is None:
        state.first_response_at = at or timezone.now()
        state.save(update_fields=["first_response_at", "updated_at"])


def mark_resolution_completed(ticket, at=None):
    state = TicketSLA.objects.select_for_update().filter(ticket=ticket).first()
    if state and state.resolution_completed_at is None:
        state.resolution_completed_at = at or timezone.now()
        state.save(update_fields=["resolution_completed_at", "updated_at"])


def _escalate(state, ticket, milestone, breached_at):
    escalation, created = SLAEscalation.objects.get_or_create(
        ticket_sla=state,
        milestone=milestone,
        defaults={"breached_at": breached_at},
    )
    if not created:
        return False

    recipient_ids = set(
        Membership.objects.filter(
            organization=ticket.organization,
            is_active=True,
            role__in=ESCALATION_ROLES,
        ).values_list("user_id", flat=True)
    )
    if ticket.assignee_id:
        recipient_ids.add(ticket.assignee_id)
    milestone_label = (
        "response" if milestone == SLAEscalation.Milestone.RESPONSE else "resolution"
    )
    for recipient_id in recipient_ids:
        Notification.objects.create(
            organization=ticket.organization,
            recipient_id=recipient_id,
            ticket=ticket,
            kind=f"sla_{milestone}",
            message=f"{ticket} has breached its {milestone_label} SLA.",
        )
    publish_ticket_event(ticket, "ticket.sla")
    return True


def process_due_slas(*, now=None, batch_size=500):
    """Atomically mark overdue deadlines and create one escalation per milestone."""
    now = now or timezone.now()
    overdue_response = Q(
        response_due_at__lte=now,
        response_breached_at__isnull=True,
    ) & (
        Q(first_response_at__isnull=True)
        | Q(first_response_at__gt=F("response_due_at"))
    )
    overdue_resolution = Q(
        resolution_due_at__lte=now,
        resolution_breached_at__isnull=True,
    ) & (
        Q(resolution_completed_at__isnull=True)
        | Q(resolution_completed_at__gt=F("resolution_due_at"))
    )
    candidates = list(
        TicketSLA.objects.filter(
            overdue_response | overdue_resolution,
            ticket__archived_at__isnull=True,
        )
        .order_by("ticket_id")
        .values_list("ticket_id", flat=True)[:batch_size]
    )
    processed = 0
    for ticket_id in candidates:
        with transaction.atomic():
            ticket = (
                Ticket.objects.select_for_update(skip_locked=True)
                .filter(pk=ticket_id, archived_at__isnull=True)
                .first()
            )
            if ticket is None:
                continue
            state = (
                TicketSLA.objects.select_for_update()
                .filter(ticket_id=ticket_id)
                .first()
            )
            if state is None:
                continue

            response_breached_at = state.response_breached_at
            resolution_breached_at = state.resolution_breached_at
            if (
                state.response_due_at
                and state.response_due_at <= now
                and response_breached_at is None
                and (
                    state.first_response_at is None
                    or state.first_response_at > state.response_due_at
                )
            ):
                response_breached_at = state.response_due_at
                state.response_breached_at = response_breached_at
                _escalate(
                    state,
                    ticket,
                    SLAEscalation.Milestone.RESPONSE,
                    response_breached_at,
                )

            completed_at = state.resolution_completed_at
            if completed_at is None and ticket.status in TERMINAL_STATUSES:
                completed_at = ticket.resolved_at or ticket.updated_at
                state.resolution_completed_at = completed_at
            if (
                state.resolution_due_at
                and state.resolution_due_at <= now
                and resolution_breached_at is None
                and (completed_at is None or completed_at > state.resolution_due_at)
            ):
                resolution_breached_at = state.resolution_due_at
                state.resolution_breached_at = resolution_breached_at
                _escalate(
                    state,
                    ticket,
                    SLAEscalation.Milestone.RESOLUTION,
                    resolution_breached_at,
                )

            state.save(
                update_fields=[
                    "response_breached_at",
                    "resolution_breached_at",
                    "resolution_completed_at",
                    "updated_at",
                ]
            )
            processed += 1
    return {"checked": processed, "candidates": len(candidates)}
