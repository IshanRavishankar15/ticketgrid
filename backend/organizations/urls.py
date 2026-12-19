from django.urls import path

from .views import (
    InvitationAcceptView,
    InvitationCollectionView,
    InvitationDetailView,
    MemberCollectionView,
    MemberDetailView,
    OrganizationCollectionView,
    OrganizationDetailView,
    TeamCollectionView,
    TeamDetailView,
    TeamMemberCollectionView,
    TeamMemberDetailView,
)

urlpatterns = [
    path("orgs/", OrganizationCollectionView.as_view(), name="organizations"),
    path(
        "orgs/<slug:slug>/",
        OrganizationDetailView.as_view(),
        name="organization-detail",
    ),
    path(
        "orgs/<slug:slug>/members/",
        MemberCollectionView.as_view(),
        name="organization-members",
    ),
    path(
        "orgs/<slug:slug>/members/<int:member_id>/",
        MemberDetailView.as_view(),
        name="organization-member-detail",
    ),
    path(
        "orgs/<slug:slug>/teams/",
        TeamCollectionView.as_view(),
        name="organization-teams",
    ),
    path(
        "orgs/<slug:slug>/teams/<int:team_id>/",
        TeamDetailView.as_view(),
        name="organization-team-detail",
    ),
    path(
        "orgs/<slug:slug>/teams/<int:team_id>/members/",
        TeamMemberCollectionView.as_view(),
        name="team-members",
    ),
    path(
        "orgs/<slug:slug>/teams/<int:team_id>/members/<int:user_id>/",
        TeamMemberDetailView.as_view(),
        name="team-member-detail",
    ),
    path(
        "orgs/<slug:slug>/invitations/",
        InvitationCollectionView.as_view(),
        name="organization-invitations",
    ),
    path(
        "orgs/<slug:slug>/invitations/<int:invitation_id>/",
        InvitationDetailView.as_view(),
        name="organization-invitation-detail",
    ),
    path(
        "invitations/accept/", InvitationAcceptView.as_view(), name="accept-invitation"
    ),
]
