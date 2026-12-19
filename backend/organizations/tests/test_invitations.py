from datetime import timedelta

import pytest
from django.core import mail
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from organizations.models import Invitation, Membership, MembershipRole
from organizations.services import create_invitation, create_organization

pytestmark = pytest.mark.django_db


@pytest.fixture
def invite_context():
    admin = User.objects.create_user(
        email="admin@example.com", password="Stronger-Pass-123!", display_name="Admin"
    )
    organization = create_organization(name="Invited Workspace", creator=admin)
    invitation, token = create_invitation(
        organization=organization,
        email="new-member@example.com",
        role=MembershipRole.AGENT,
        invited_by=admin,
    )
    return admin, organization, invitation, token


def test_invitation_accept_creates_user_membership_and_one_time_use(invite_context):
    _admin, organization, invitation, token = invite_context
    client = APIClient()
    response = client.post(
        reverse("accept-invitation"),
        {
            "token": token,
            "display_name": "New Member",
            "password": "Stronger-Pass-123!",
        },
        format="json",
    )

    assert response.status_code == 200
    member = User.objects.get(email="new-member@example.com")
    membership = Membership.objects.get(organization=organization, user=member)
    assert membership.role == MembershipRole.AGENT
    assert response.data["user"]["email"] == member.email
    assert client.get(reverse("current-user")).status_code == 200

    replay = APIClient().post(
        reverse("accept-invitation"),
        {
            "token": token,
            "display_name": "New Member",
            "password": "Stronger-Pass-123!",
        },
        format="json",
    )
    assert replay.status_code == 400
    invitation.refresh_from_db()
    assert invitation.accepted_at is not None


def test_invitation_requires_matching_signed_in_email(invite_context):
    admin, _organization, _invitation, token = invite_context
    client = APIClient()
    client.force_authenticate(admin)

    response = client.post(
        reverse("accept-invitation"), {"token": token}, format="json"
    )
    assert response.status_code == 400


def test_expired_invitation_is_rejected(invite_context):
    _admin, _organization, invitation, token = invite_context
    Invitation.objects.filter(pk=invitation.pk).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )

    response = APIClient().post(
        reverse("accept-invitation"),
        {
            "token": token,
            "display_name": "New Member",
            "password": "Stronger-Pass-123!",
        },
        format="json",
    )
    assert response.status_code == 400
    assert not User.objects.filter(email="new-member@example.com").exists()


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
def test_organization_admin_can_create_team_and_send_invitation(invite_context):
    admin, organization, _existing_invitation, _token = invite_context
    client = APIClient()
    client.force_authenticate(admin)

    team_response = client.post(
        reverse("organization-teams", args=[organization.slug]),
        {"name": "Customer Care", "description": "Customer support requests"},
        format="json",
    )
    invitation_response = client.post(
        reverse("organization-invitations", args=[organization.slug]),
        {"email": "another-member@example.com", "role": MembershipRole.TEAM_LEAD},
        format="json",
    )

    assert team_response.status_code == 201
    assert team_response.data["member_count"] == 0
    assert invitation_response.status_code == 201
    assert invitation_response.data["email"] == "another-member@example.com"
    assert "token_digest" not in invitation_response.data
    assert len(mail.outbox) == 1
    assert "/accept-invitation?token=" in mail.outbox[0].body
