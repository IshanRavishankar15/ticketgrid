import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User
from organizations.models import Membership, MembershipRole, Team
from organizations.services import create_organization

pytestmark = pytest.mark.django_db


@pytest.fixture
def setup_workspaces():
    admin_a = User.objects.create_user(
        email="admin-a@example.com",
        password="Stronger-Pass-123!",
        display_name="Admin A",
    )
    admin_b = User.objects.create_user(
        email="admin-b@example.com",
        password="Stronger-Pass-123!",
        display_name="Admin B",
    )
    requester = User.objects.create_user(
        email="requester@example.com",
        password="Stronger-Pass-123!",
        display_name="Requester",
    )
    organization_a = create_organization(name="Workspace A", creator=admin_a)
    organization_b = create_organization(name="Workspace B", creator=admin_b)
    Membership.objects.create(
        organization=organization_a, user=requester, role=MembershipRole.REQUESTER
    )
    team = Team.objects.create(
        organization=organization_a, name="Support", slug="support"
    )
    return admin_a, admin_b, requester, organization_a, organization_b, team


def test_organization_data_is_not_visible_to_other_tenants(setup_workspaces):
    _admin_a, admin_b, _requester, org_a, _org_b, _team = setup_workspaces
    client = APIClient()
    client.force_authenticate(admin_b)

    assert (
        client.get(reverse("organization-detail", args=[org_a.slug])).status_code == 404
    )
    assert (
        client.get(reverse("organization-members", args=[org_a.slug])).status_code
        == 404
    )
    assert (
        client.get(reverse("organization-teams", args=[org_a.slug])).status_code == 404
    )
    assert (
        client.get(reverse("organization-invitations", args=[org_a.slug])).status_code
        == 404
    )


def test_non_admin_cannot_manage_members_teams_or_invitations(setup_workspaces):
    _admin_a, _admin_b, requester, org_a, _org_b, team = setup_workspaces
    client = APIClient()
    client.force_authenticate(requester)

    assert (
        client.patch(
            reverse(
                "organization-member-detail",
                args=[org_a.slug, requester.memberships.get().id],
            ),
            {"role": MembershipRole.AGENT},
            format="json",
        ).status_code
        == 403
    )
    assert (
        client.post(
            reverse("organization-teams", args=[org_a.slug]),
            {"name": "New team"},
            format="json",
        ).status_code
        == 403
    )
    assert (
        client.post(
            reverse("organization-invitations", args=[org_a.slug]),
            {"email": "new@example.com", "role": MembershipRole.AGENT},
            format="json",
        ).status_code
        == 403
    )
    assert (
        client.delete(
            reverse("team-member-detail", args=[org_a.slug, team.id, requester.id])
        ).status_code
        == 403
    )


def test_team_members_must_belong_to_the_same_organization(setup_workspaces):
    _admin_a, admin_b, _requester, org_a, _org_b, team = setup_workspaces
    client = APIClient()
    client.force_authenticate(admin_b)

    # The foreign organization is not visible through the URL, even for its own admin.
    response = client.post(
        reverse("team-members", args=[org_a.slug, team.id]),
        {"user_id": admin_b.id},
        format="json",
    )
    assert response.status_code == 404

    admin_a = User.objects.get(email="admin-a@example.com")
    client.force_authenticate(admin_a)
    response = client.post(
        reverse("team-members", args=[org_a.slug, team.id]),
        {"user_id": admin_b.id},
        format="json",
    )
    assert response.status_code == 400
    assert team.members.count() == 0


def test_last_active_admin_cannot_be_demoted_or_removed(setup_workspaces):
    admin_a, _admin_b, _requester, org_a, _org_b, _team = setup_workspaces
    admin_membership = admin_a.memberships.get(organization=org_a)
    client = APIClient()
    client.force_authenticate(admin_a)

    demote = client.patch(
        reverse("organization-member-detail", args=[org_a.slug, admin_membership.id]),
        {"role": MembershipRole.AGENT},
        format="json",
    )
    remove = client.delete(
        reverse("organization-member-detail", args=[org_a.slug, admin_membership.id])
    )
    assert demote.status_code == remove.status_code == 409
    admin_membership.refresh_from_db()
    assert admin_membership.role == MembershipRole.ORG_ADMIN
    assert admin_membership.is_active


def test_removing_member_clears_team_access(setup_workspaces):
    admin_a, _admin_b, requester, org_a, _org_b, team = setup_workspaces
    team.members.add(requester)
    membership = requester.memberships.get(organization=org_a)
    client = APIClient()
    client.force_authenticate(admin_a)

    response = client.delete(
        reverse("organization-member-detail", args=[org_a.slug, membership.id])
    )

    assert response.status_code == 204
    membership.refresh_from_db()
    assert not membership.is_active
    assert team.members.count() == 0
