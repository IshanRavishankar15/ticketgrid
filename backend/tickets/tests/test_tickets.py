import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User
from organizations.models import Membership, MembershipRole, Team
from organizations.services import create_organization
from tickets.models import Ticket, TicketCategory, TicketPriority, TicketStatus

pytestmark = pytest.mark.django_db


@pytest.fixture
def ticket_context():
    admin = User.objects.create_user(
        email="desk-admin@example.com",
        password="Stronger-Pass-123!",
        display_name="Desk Admin",
    )
    requester = User.objects.create_user(
        email="desk-requester@example.com",
        password="Stronger-Pass-123!",
        display_name="Desk Requester",
    )
    agent = User.objects.create_user(
        email="desk-agent@example.com",
        password="Stronger-Pass-123!",
        display_name="Desk Agent",
    )
    other_admin = User.objects.create_user(
        email="other-admin@example.com",
        password="Stronger-Pass-123!",
        display_name="Other Admin",
    )
    org = create_organization(name="Ticket Desk", creator=admin)
    other_org = create_organization(name="Other Desk", creator=other_admin)
    Membership.objects.create(
        organization=org, user=requester, role=MembershipRole.REQUESTER
    )
    Membership.objects.create(organization=org, user=agent, role=MembershipRole.AGENT)
    team = Team.objects.create(organization=org, name="Support", slug="support")
    category = TicketCategory.objects.create(organization=org, name="Access")
    ticket = Ticket.objects.create(
        organization=org,
        requester=requester,
        title="VPN access",
        description="Cannot connect to VPN",
        category=category,
    )
    return admin, requester, agent, other_admin, org, other_org, team, category, ticket


def test_requester_creates_and_lists_only_their_own_tickets(ticket_context):
    (
        _admin,
        requester,
        other_admin,
        _foreign_admin,
        org,
        _other_org,
        _team,
        _category,
        ticket,
    ) = ticket_context
    another_request = Ticket.objects.create(
        organization=org,
        requester=other_admin,
        title="Private request",
        description="Internal details",
    )
    client = APIClient()
    client.force_authenticate(requester)

    response = client.get(reverse("tickets", args=[org.slug]))
    assert response.status_code == 200
    assert response.data["count"] == 1
    assert response.data["results"][0]["id"] == ticket.id
    assert another_request.id not in [item["id"] for item in response.data["results"]]

    created = client.post(
        reverse("tickets", args=[org.slug]),
        {
            "title": "New laptop",
            "description": "Need a replacement",
            "priority": "high",
        },
        format="json",
    )
    assert created.status_code == 201
    assert created.data["requester"] == requester.id
    assert created.data["status"] == TicketStatus.NEW


def test_agent_can_filter_and_update_ticket_and_requester_cannot_mutate(ticket_context):
    (
        _admin,
        requester,
        agent,
        _other_admin,
        org,
        _other_org,
        _team,
        _category,
        ticket,
    ) = ticket_context
    client = APIClient()
    client.force_authenticate(agent)
    response = client.get(
        reverse("tickets", args=[org.slug]),
        {"priority": TicketPriority.NORMAL, "search": "VPN"},
    )
    assert response.status_code == 200
    assert response.data["results"][0]["key"] == f"TG-{ticket.id:06d}"
    updated = client.patch(
        reverse("ticket-detail", args=[org.slug, ticket.id]),
        {"status": TicketStatus.IN_PROGRESS, "assignee": agent.id},
        format="json",
    )
    assert updated.status_code == 200
    assert updated.data["status"] == TicketStatus.IN_PROGRESS
    assert updated.data["assignee"] == agent.id

    client.force_authenticate(requester)
    assert (
        client.patch(
            reverse("ticket-detail", args=[org.slug, ticket.id]),
            {"title": "Overwritten"},
            format="json",
        ).status_code
        == 403
    )


def test_ticket_and_related_data_are_scoped_to_active_organization(ticket_context):
    (
        _admin,
        _requester,
        _agent,
        foreign_admin,
        org,
        other_org,
        foreign_team,
        _category,
        ticket,
    ) = ticket_context
    client = APIClient()
    client.force_authenticate(foreign_admin)
    assert client.get(reverse("tickets", args=[org.slug])).status_code == 404
    assert (
        client.get(reverse("ticket-detail", args=[org.slug, ticket.id])).status_code
        == 404
    )

    admin = User.objects.get(email="desk-admin@example.com")
    client.force_authenticate(admin)
    foreign_team = Team.objects.create(
        organization=other_org, name="Foreign", slug="foreign"
    )
    response = client.patch(
        reverse("ticket-detail", args=[org.slug, ticket.id]),
        {"team": foreign_team.id},
        format="json",
    )
    assert response.status_code == 400
    ticket.refresh_from_db()
    assert ticket.team_id is None


def test_category_validation_and_archiving(ticket_context):
    (
        admin,
        _requester,
        _agent,
        _foreign_admin,
        org,
        _other_org,
        _team,
        category,
        ticket,
    ) = ticket_context
    client = APIClient()
    client.force_authenticate(admin)
    duplicate = client.post(
        reverse("ticket-categories", args=[org.slug]), {"name": "access"}, format="json"
    )
    assert duplicate.status_code == 400
    archived = client.delete(reverse("ticket-detail", args=[org.slug, ticket.id]))
    assert archived.status_code == 204
    assert Ticket.objects.filter(pk=ticket.id, archived_at__isnull=False).exists()
    category.refresh_from_db()
    assert category.is_active
