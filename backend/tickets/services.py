from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from organizations.models import MembershipRole

from .models import TicketStatus

SUPPORT_ROLES = {
    MembershipRole.AGENT,
    MembershipRole.TEAM_LEAD,
    MembershipRole.ORG_ADMIN,
}


def can_manage_tickets(membership):
    return membership.role in SUPPORT_ROLES


def apply_ticket_update(ticket, validated_data):
    if "status" in validated_data and validated_data["status"] != ticket.status:
        if validated_data["status"] == TicketStatus.RESOLVED:
            ticket.resolved_at = timezone.now()
        elif ticket.status == TicketStatus.RESOLVED:
            ticket.resolved_at = None
    for field, value in validated_data.items():
        setattr(ticket, field, value)
    ticket.save()
    return ticket


def require_ticket_manager(membership):
    if not can_manage_tickets(membership):
        raise PermissionDenied("Support team access is required to manage tickets.")
