from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import close_old_connections, connection, connections
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from organizations.models import Membership, MembershipRole, Team
from organizations.services import create_organization
from tickets.models import (
    Notification,
    SLAEscalation,
    Ticket,
    TicketActivity,
    TicketCategory,
    TicketComment,
    TicketPriority,
    TicketSLA,
    TicketStatus,
    WorkflowTransition,
)
from tickets.sla import initialize_ticket_sla, process_due_slas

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
    assert TicketActivity.objects.filter(
        ticket_id=created.data["id"], action="created"
    ).exists()


def test_analytics_are_tenant_scoped_and_requester_scoped(ticket_context):
    (
        _admin,
        requester,
        _agent,
        _foreign_admin,
        org,
        _other_org,
        _team,
        _category,
        ticket,
    ) = ticket_context
    client = APIClient()
    client.force_authenticate(requester)
    response = client.get(reverse("ticket-analytics", args=[org.slug]))
    assert response.status_code == 200
    assert response.data["total"] == 1
    assert response.data["statuses"][ticket.status] == 1
    client.force_authenticate(_foreign_admin)
    assert client.get(reverse("ticket-analytics", args=[org.slug])).status_code == 404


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
        {
            "status": TicketStatus.IN_PROGRESS,
            "assignee": agent.id,
            "expected_version": ticket.version,
        },
        format="json",
    )
    assert updated.status_code == 200
    assert updated.data["status"] == TicketStatus.IN_PROGRESS
    assert updated.data["assignee"] == agent.id

    client.force_authenticate(requester)
    assert (
        client.patch(
            reverse("ticket-detail", args=[org.slug, ticket.id]),
            {"title": "Overwritten", "expected_version": ticket.version},
            format="json",
        ).status_code
        == 403
    )


def test_assignment_filters_and_ordering_are_applied(ticket_context):
    (
        _admin,
        requester,
        agent,
        _other_admin,
        org,
        _other_org,
        _team,
        _category,
        unassigned_ticket,
    ) = ticket_context
    assigned_ticket = Ticket.objects.create(
        organization=org,
        requester=requester,
        assignee=agent,
        title="Account recovery",
        description="Restore access",
    )
    client = APIClient()
    client.force_authenticate(agent)

    unassigned = client.get(
        reverse("tickets", args=[org.slug]), {"assignee": "unassigned"}
    )
    mine = client.get(reverse("tickets", args=[org.slug]), {"assignee": "me"})
    ordered = client.get(reverse("tickets", args=[org.slug]), {"ordering": "title"})

    assert [item["id"] for item in unassigned.data["results"]] == [unassigned_ticket.id]
    assert [item["id"] for item in mine.data["results"]] == [assigned_ticket.id]
    assert [item["title"] for item in ordered.data["results"]] == [
        "Account recovery",
        "VPN access",
    ]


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
        {"team": foreign_team.id, "expected_version": ticket.version},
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
    archived = client.delete(
        reverse("ticket-detail", args=[org.slug, ticket.id]),
        {"expected_version": ticket.version},
        format="json",
    )
    assert archived.status_code == 204
    assert Ticket.objects.filter(pk=ticket.id, archived_at__isnull=False).exists()
    category.refresh_from_db()
    assert category.is_active


def test_stale_ticket_edit_returns_conflict_without_overwriting_data(ticket_context):
    (
        admin,
        _requester,
        _agent,
        _other_admin,
        org,
        _other_org,
        _team,
        _category,
        ticket,
    ) = ticket_context
    client = APIClient()
    client.force_authenticate(admin)
    first = client.patch(
        reverse("ticket-detail", args=[org.slug, ticket.id]),
        {"title": "Updated by first editor", "expected_version": 1},
        format="json",
    )
    stale = client.patch(
        reverse("ticket-detail", args=[org.slug, ticket.id]),
        {"title": "Lost update", "expected_version": 1},
        format="json",
    )
    assert first.status_code == 200
    assert first.data["version"] == 2
    assert stale.status_code == 409
    assert stale.data["current_version"] == 2
    ticket.refresh_from_db()
    assert ticket.title == "Updated by first editor"
    assert ticket.version == 2
    assert list(ticket.activities.values_list("action", flat=True)) == ["updated"]


def test_workflow_rules_are_admin_configurable_and_role_enforced(ticket_context):
    (
        admin,
        _requester,
        agent,
        _other_admin,
        org,
        _other_org,
        _team,
        _category,
        ticket,
    ) = ticket_context
    client = APIClient()
    client.force_authenticate(admin)
    rules = client.get(reverse("organization-workflow", args=[org.slug]))
    assert rules.status_code == 200
    assert rules.data
    configured = [rule for rule in rules.data if rule["from_status"] != "new"]
    saved = client.put(
        reverse("organization-workflow", args=[org.slug]),
        {"transitions": configured},
        format="json",
    )
    assert saved.status_code == 200
    assert not WorkflowTransition.objects.filter(
        organization=org, from_status="new"
    ).exists()
    client.force_authenticate(agent)
    blocked = client.patch(
        reverse("ticket-detail", args=[org.slug, ticket.id]),
        {"status": TicketStatus.IN_PROGRESS, "expected_version": ticket.version},
        format="json",
    )
    assert blocked.status_code == 400
    assert (
        TicketActivity.objects.filter(ticket=ticket, action="transitioned").count() == 0
    )


@pytest.mark.django_db(transaction=True)
def test_concurrent_claim_has_exactly_one_winner(ticket_context):
    assert connection.vendor == "postgresql", (
        "Concurrent claim correctness must run against PostgreSQL."
    )
    (
        _admin,
        _requester,
        agent,
        other_admin,
        org,
        _other_org,
        _team,
        _category,
        ticket,
    ) = ticket_context
    Membership.objects.create(
        organization=org, user=other_admin, role=MembershipRole.AGENT
    )
    barrier = Barrier(2)

    def attempt(user_id):
        close_old_connections()
        try:
            user = User.objects.get(pk=user_id)
            client = APIClient()
            client.force_authenticate(user)
            barrier.wait(timeout=5)
            result = client.post(
                reverse("ticket-claim", args=[org.slug, ticket.id]), {}, format="json"
            )
            return result.status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt, [agent.id, other_admin.id]))

    assert sorted(results) == [200, 409]
    ticket.refresh_from_db()
    assert ticket.assignee_id in {agent.id, other_admin.id}
    assert ticket.version == 2
    assert ticket.activities.filter(action="claimed").count() == 1


def test_comments_internal_notes_mentions_and_notifications_are_scoped(ticket_context):
    admin, requester, agent, _other_admin, org, other_org, _team, _category, ticket = (
        ticket_context
    )
    client = APIClient()
    client.force_authenticate(agent)
    public = client.post(
        reverse("ticket-comments", args=[org.slug, ticket.id]),
        {"body": "I am investigating this.", "mentioned_user_ids": [requester.id]},
        format="json",
    )
    assert public.status_code == 201
    assert Notification.objects.filter(
        recipient=requester, comment_id=public.data["id"], kind="mention"
    ).exists()
    note = client.post(
        reverse("ticket-comments", args=[org.slug, ticket.id]),
        {"body": "Check the access logs.", "is_internal": True},
        format="json",
    )
    assert note.status_code == 201
    client.force_authenticate(requester)
    comments = client.get(reverse("ticket-comments", args=[org.slug, ticket.id]))
    assert comments.status_code == 200
    assert [item["body"] for item in comments.data] == ["I am investigating this."]
    activity = client.get(reverse("ticket-activity", args=[org.slug, ticket.id]))
    assert all(item["action"] != "internal_note" for item in activity.data)
    denied = client.post(
        reverse("ticket-comments", args=[org.slug, ticket.id]),
        {"body": "Can I write this internally?", "is_internal": True},
        format="json",
    )
    assert denied.status_code == 403
    assert TicketComment.objects.filter(ticket=ticket).count() == 2
    assert (
        client.get(
            reverse("ticket-comments", args=[other_org.slug, ticket.id])
        ).status_code
        == 404
    )
    inbox = client.get(reverse("notifications", args=[org.slug]))
    assert inbox.status_code == 200
    read = client.post(
        reverse("notification-read", args=[org.slug, inbox.data[0]["id"]]),
        {},
        format="json",
    )
    assert read.status_code == 200
    assert read.data["read_at"] is not None


def test_comment_upload_is_persisted_and_invalid_upload_rejected(ticket_context):
    (
        _admin,
        _requester,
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
    upload = SimpleUploadedFile(
        "trace.txt", b"Connection timed out", content_type="text/plain"
    )
    response = client.post(
        reverse("ticket-comments", args=[org.slug, ticket.id]),
        {"body": "Attached a trace.", "attachments": [upload]},
        format="multipart",
    )
    assert response.status_code == 201
    assert response.data["attachments"][0]["original_name"] == "trace.txt"
    assert response.data["attachments"][0]["size"] == len(b"Connection timed out")
    download = client.get(response.data["attachments"][0]["url"])
    assert download.status_code == 200
    assert download["Content-Disposition"].startswith("attachment;")
    bad = SimpleUploadedFile("payload.html", b"<script>", content_type="text/html")
    rejected = client.post(
        reverse("ticket-comments", args=[org.slug, ticket.id]),
        {"body": "Bad upload.", "attachments": [bad]},
        format="multipart",
    )
    assert rejected.status_code == 400


def test_sla_policies_are_admin_only_and_snapshot_new_ticket_deadlines(ticket_context):
    (
        admin,
        _requester,
        agent,
        _other_admin,
        org,
        _other_org,
        _team,
        _category,
        _ticket,
    ) = ticket_context
    client = APIClient()
    client.force_authenticate(agent)
    initial = client.get(reverse("organization-sla", args=[org.slug]))
    assert initial.status_code == 200
    assert len(initial.data) == 4
    policies = [dict(item) for item in initial.data]
    for item in policies:
        if item["priority"] == "urgent":
            item["response_minutes"] = 7
            item["resolution_minutes"] = 70
    assert (
        client.put(
            reverse("organization-sla", args=[org.slug]),
            {"policies": policies},
            format="json",
        ).status_code
        == 403
    )
    client.force_authenticate(admin)
    saved = client.put(
        reverse("organization-sla", args=[org.slug]),
        {"policies": policies},
        format="json",
    )
    assert saved.status_code == 200
    created = client.post(
        reverse("tickets", args=[org.slug]),
        {
            "title": "Urgent incident",
            "description": "Production unavailable",
            "priority": "urgent",
        },
        format="json",
    )
    assert created.status_code == 201
    assert created.data["sla"]["response_due_at"]
    state = TicketSLA.objects.get(ticket_id=created.data["id"])
    assert state.policy.response_minutes == 7
    assert state.response_due_at - state.ticket.created_at == timedelta(minutes=7)
    first_reply = client.post(
        reverse("ticket-comments", args=[org.slug, created.data["id"]]),
        {"body": "I am on it."},
        format="json",
    )
    assert first_reply.status_code == 201
    state.refresh_from_db()
    assert state.first_response_at is not None
    resolved = client.patch(
        reverse("ticket-detail", args=[org.slug, created.data["id"]]),
        {"status": "in_progress", "expected_version": created.data["version"]},
        format="json",
    )
    assert resolved.status_code == 200
    resolved = client.patch(
        reverse("ticket-detail", args=[org.slug, created.data["id"]]),
        {"status": "resolved", "expected_version": resolved.data["version"]},
        format="json",
    )
    assert resolved.status_code == 200
    state.refresh_from_db()
    assert state.resolution_completed_at is not None


@pytest.mark.django_db(transaction=True)
def test_concurrent_sla_scans_create_one_escalation_and_notifications(ticket_context):
    assert connection.vendor == "postgresql"
    (
        _admin,
        _requester,
        agent,
        _other_admin,
        org,
        _other_org,
        _team,
        _category,
        ticket,
    ) = ticket_context
    ticket.assignee = agent
    ticket.save(update_fields=["assignee"])
    state = initialize_ticket_sla(ticket)
    now = timezone.now()
    state.response_due_at = now - timedelta(minutes=2)
    state.resolution_due_at = now - timedelta(minutes=1)
    state.save(update_fields=["response_due_at", "resolution_due_at"])
    barrier = Barrier(2)

    def scan(_worker):
        close_old_connections()
        try:
            barrier.wait(timeout=5)
            return process_due_slas(now=now)
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(scan, range(2)))
    assert SLAEscalation.objects.filter(ticket_sla=state).count() == 2
    assert set(
        SLAEscalation.objects.filter(ticket_sla=state).values_list(
            "milestone", flat=True
        )
    ) == {"response", "resolution"}
    assert (
        Notification.objects.filter(ticket=ticket, kind__startswith="sla_").count() == 4
    )
    state.refresh_from_db()
    assert state.response_breached_at == state.response_due_at
    assert state.resolution_breached_at == state.resolution_due_at
    assert process_due_slas(now=now)["candidates"] == 0
