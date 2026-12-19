from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Count, OuterRef, Subquery
from django.http import Http404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.views import user_payload

from .models import (
    Invitation,
    Membership,
    MembershipRole,
    Organization,
    Team,
    TeamMembership,
)
from .serializers import (
    AddTeamMemberSerializer,
    InvitationAcceptSerializer,
    InvitationCreateSerializer,
    InvitationSerializer,
    MemberRoleSerializer,
    MemberSerializer,
    OrganizationCreateSerializer,
    OrganizationSerializer,
    OrganizationUpdateSerializer,
    TeamMemberSerializer,
    TeamSerializer,
)
from .services import accept_invitation, create_invitation, create_organization


def organization_membership(request, slug):
    membership = (
        Membership.objects.select_related("organization", "user")
        .filter(
            organization__slug=slug,
            organization__is_active=True,
            user=request.user,
            is_active=True,
        )
        .first()
    )
    if membership is None:
        raise Http404("Organization not found.")
    return membership


def require_organization_admin(membership):
    if membership.role != MembershipRole.ORG_ADMIN:
        raise PermissionDenied("Organization admin access is required.")


def organization_data(organization, membership):
    organization.current_membership = membership
    return OrganizationSerializer(organization).data


class OrganizationCollectionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        memberships = Membership.objects.filter(
            user=request.user,
            is_active=True,
            organization__is_active=True,
        ).select_related("organization")
        return Response(
            [
                organization_data(membership.organization, membership)
                for membership in memberships
            ]
        )

    def post(self, request):
        serializer = OrganizationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        organization = create_organization(
            name=serializer.validated_data["name"], creator=request.user
        )
        membership = Membership.objects.get(
            organization=organization, user=request.user
        )
        return Response(
            organization_data(organization, membership), status=status.HTTP_201_CREATED
        )


class OrganizationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        membership = organization_membership(request, slug)
        return Response(organization_data(membership.organization, membership))

    def patch(self, request, slug):
        membership = organization_membership(request, slug)
        require_organization_admin(membership)
        serializer = OrganizationUpdateSerializer(
            membership.organization, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        organization = serializer.save()
        return Response(organization_data(organization, membership))


class MemberCollectionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        membership = organization_membership(request, slug)
        queryset = Membership.objects.filter(
            organization=membership.organization, is_active=True
        ).select_related("user")
        return Response(MemberSerializer(queryset, many=True).data)


class MemberDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_object(self, request, slug, member_id):
        membership = organization_membership(request, slug)
        require_organization_admin(membership)
        target = (
            Membership.objects.filter(
                organization=membership.organization, pk=member_id, is_active=True
            )
            .select_related("user")
            .first()
        )
        if target is None:
            raise Http404("Member not found.")
        return membership, target

    @transaction.atomic
    def patch(self, request, slug, member_id):
        actor, target = self.get_object(request, slug, member_id)
        Organization.objects.select_for_update().get(pk=actor.organization_id)
        actor.refresh_from_db(fields=["role", "is_active"])
        if not actor.is_active or actor.role != MembershipRole.ORG_ADMIN:
            raise PermissionDenied("Organization admin access is required.")
        target.refresh_from_db()
        if not target.is_active:
            raise Http404("Member not found.")
        serializer = MemberRoleSerializer(target, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        new_role = serializer.validated_data.get("role", target.role)
        if (
            target.role == MembershipRole.ORG_ADMIN
            and new_role != MembershipRole.ORG_ADMIN
            and Membership.objects.filter(
                organization=actor.organization,
                role=MembershipRole.ORG_ADMIN,
                is_active=True,
            ).count()
            <= 1
        ):
            return Response(
                {"detail": "An organization must have at least one active admin."},
                status=status.HTTP_409_CONFLICT,
            )
        serializer.save()
        if new_role == MembershipRole.REQUESTER:
            TeamMembership.objects.filter(
                team__organization=actor.organization, user=target.user
            ).delete()
        return Response(MemberSerializer(target).data)

    @transaction.atomic
    def delete(self, request, slug, member_id):
        actor, target = self.get_object(request, slug, member_id)
        Organization.objects.select_for_update().get(pk=actor.organization_id)
        actor.refresh_from_db(fields=["role", "is_active"])
        if not actor.is_active or actor.role != MembershipRole.ORG_ADMIN:
            raise PermissionDenied("Organization admin access is required.")
        target.refresh_from_db()
        if not target.is_active:
            raise Http404("Member not found.")
        if (
            target.role == MembershipRole.ORG_ADMIN
            and Membership.objects.filter(
                organization=actor.organization,
                role=MembershipRole.ORG_ADMIN,
                is_active=True,
            ).count()
            <= 1
        ):
            return Response(
                {"detail": "An organization must have at least one active admin."},
                status=status.HTTP_409_CONFLICT,
            )
        target.is_active = False
        target.save(update_fields=["is_active"])
        TeamMembership.objects.filter(
            team__organization=actor.organization, user=target.user
        ).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TeamCollectionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        membership = organization_membership(request, slug)
        queryset = Team.objects.filter(organization=membership.organization).annotate(
            member_count=Count("memberships")
        )
        return Response(TeamSerializer(queryset, many=True).data)

    def post(self, request, slug):
        membership = organization_membership(request, slug)
        require_organization_admin(membership)
        serializer = TeamSerializer(
            data=request.data, context={"organization": membership.organization}
        )
        serializer.is_valid(raise_exception=True)
        team = serializer.save()
        team.member_count = 0
        return Response(
            TeamSerializer(
                team, context={"organization": membership.organization}
            ).data,
            status=status.HTTP_201_CREATED,
        )


class TeamDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_team(self, request, slug, team_id, *, admin_only=False):
        membership = organization_membership(request, slug)
        if admin_only:
            require_organization_admin(membership)
        team = (
            Team.objects.filter(organization=membership.organization, pk=team_id)
            .annotate(member_count=Count("memberships"))
            .first()
        )
        if team is None:
            raise Http404("Team not found.")
        return membership, team

    def get(self, request, slug, team_id):
        _membership, team = self.get_team(request, slug, team_id)
        return Response(TeamSerializer(team).data)

    def patch(self, request, slug, team_id):
        membership, team = self.get_team(request, slug, team_id, admin_only=True)
        serializer = TeamSerializer(
            team,
            data=request.data,
            partial=True,
            context={"organization": membership.organization},
        )
        serializer.is_valid(raise_exception=True)
        team = serializer.save()
        team.member_count = team.memberships.count()
        return Response(TeamSerializer(team).data)

    def delete(self, request, slug, team_id):
        _membership, team = self.get_team(request, slug, team_id, admin_only=True)
        team.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TeamMemberCollectionView(APIView):
    permission_classes = [IsAuthenticated]

    def get_team(self, request, slug, team_id, *, admin_only=False):
        membership = organization_membership(request, slug)
        if admin_only:
            require_organization_admin(membership)
        team = Team.objects.filter(
            organization=membership.organization, pk=team_id
        ).first()
        if team is None:
            raise Http404("Team not found.")
        return membership, team

    def get(self, request, slug, team_id):
        _membership, team = self.get_team(request, slug, team_id)
        member_role = Membership.objects.filter(
            organization=team.organization,
            user_id=OuterRef("user_id"),
            is_active=True,
        ).values("role")[:1]
        queryset = (
            TeamMembership.objects.filter(team=team)
            .select_related("user", "team")
            .annotate(user_role=Subquery(member_role))
        )
        return Response(TeamMemberSerializer(queryset, many=True).data)

    def post(self, request, slug, team_id):
        membership, team = self.get_team(request, slug, team_id, admin_only=True)
        serializer = AddTeamMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(
            pk=serializer.validated_data["user_id"],
            memberships__organization=membership.organization,
            memberships__is_active=True,
        ).first()
        if user is None:
            return Response(
                {"user_id": "Choose an active member of this organization."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        team_membership, created = TeamMembership.objects.get_or_create(
            team=team, user=user
        )
        result = TeamMemberSerializer(team_membership).data
        return Response(
            result, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )


class TeamMemberDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, slug, team_id, user_id):
        membership = organization_membership(request, slug)
        require_organization_admin(membership)
        team_membership = TeamMembership.objects.filter(
            team__organization=membership.organization,
            team_id=team_id,
            user_id=user_id,
        ).first()
        if team_membership is None:
            raise Http404("Team member not found.")
        team_membership.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class InvitationCollectionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        membership = organization_membership(request, slug)
        require_organization_admin(membership)
        queryset = Invitation.objects.filter(
            organization=membership.organization,
            accepted_at__isnull=True,
            revoked_at__isnull=True,
            expires_at__gt=timezone.now(),
        ).select_related("invited_by")
        return Response(InvitationSerializer(queryset, many=True).data)

    def post(self, request, slug):
        membership = organization_membership(request, slug)
        require_organization_admin(membership)
        serializer = InvitationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        invitation, token = create_invitation(
            organization=membership.organization,
            email=serializer.validated_data["email"],
            role=serializer.validated_data["role"],
            invited_by=request.user,
        )
        invite_url = (
            f"{settings.FRONTEND_BASE_URL.rstrip('/')}/accept-invitation?token={token}"
        )
        send_mail(
            f"You are invited to {membership.organization.name} on TicketGrid",
            f"{request.user.display_name} invited you to join {membership.organization.name} as "
            f"{invitation.get_role_display()}. Accept your invitation: {invite_url}\n\n"
            "This invitation expires in seven days.",
            settings.DEFAULT_FROM_EMAIL,
            [invitation.email],
            fail_silently=False,
        )
        return Response(
            InvitationSerializer(invitation).data, status=status.HTTP_201_CREATED
        )


class InvitationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, slug, invitation_id):
        membership = organization_membership(request, slug)
        require_organization_admin(membership)
        invitation = Invitation.objects.filter(
            organization=membership.organization,
            pk=invitation_id,
            accepted_at__isnull=True,
            revoked_at__isnull=True,
        ).first()
        if invitation is None:
            raise Http404("Invitation not found.")
        invitation.revoked_at = timezone.now()
        invitation.save(update_fields=["revoked_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(csrf_protect, name="dispatch")
class InvitationAcceptView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = InvitationAcceptSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        membership = accept_invitation(
            token=serializer.validated_data["token"],
            user=None if request.user.is_anonymous else request.user,
            password=serializer.validated_data.get("password"),
            display_name=serializer.validated_data.get("display_name"),
        )
        if request.user.is_anonymous:
            from django.contrib.auth import login

            login(
                request._request,
                membership.user,
                backend="django.contrib.auth.backends.ModelBackend",
            )
        return Response(
            {
                "user": user_payload(membership.user),
                "organization": {
                    "id": membership.organization_id,
                    "name": membership.organization.name,
                    "slug": membership.organization.slug,
                    "role": membership.role,
                },
            }
        )
