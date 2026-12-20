import hashlib
import secrets
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework.exceptions import ValidationError

from accounts.models import User
from tickets.services import seed_workflow_transitions
from tickets.sla import seed_sla_policies

from .models import Invitation, Membership, MembershipRole, Organization


def organization_slug(name):
    base = slugify(name)[:160] or "workspace"
    return f"{base}-{secrets.token_hex(3)}"


@transaction.atomic
def create_organization(*, name, creator, role=MembershipRole.ORG_ADMIN):
    organization = Organization.objects.create(
        name=name.strip(), slug=organization_slug(name), created_by=creator
    )
    Membership.objects.create(organization=organization, user=creator, role=role)
    seed_workflow_transitions(organization)
    seed_sla_policies(organization)
    return organization


def digest_invitation_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


@transaction.atomic
def create_invitation(*, organization, email, role, invited_by):
    email = email.strip().lower()
    if Membership.objects.filter(
        organization=organization, user__email__iexact=email, is_active=True
    ).exists():
        raise ValidationError({"email": "This person is already a member."})
    Invitation.objects.filter(
        organization=organization,
        email__iexact=email,
        accepted_at__isnull=True,
        revoked_at__isnull=True,
        expires_at__lte=timezone.now(),
    ).update(revoked_at=timezone.now())
    if Invitation.objects.filter(
        organization=organization,
        email__iexact=email,
        accepted_at__isnull=True,
        revoked_at__isnull=True,
        expires_at__gt=timezone.now(),
    ).exists():
        raise ValidationError({"email": "An active invitation already exists."})

    token = secrets.token_urlsafe(32)
    invitation = Invitation.objects.create(
        organization=organization,
        email=email,
        role=role,
        token_digest=digest_invitation_token(token),
        invited_by=invited_by,
        expires_at=timezone.now() + timedelta(days=7),
    )
    return invitation, token


@transaction.atomic
def accept_invitation(*, token, user=None, password=None, display_name=None):
    invitation = (
        Invitation.objects.select_for_update()
        .select_related("organization")
        .filter(token_digest=digest_invitation_token(token))
        .first()
    )
    now = timezone.now()
    if (
        invitation is None
        or invitation.accepted_at is not None
        or invitation.revoked_at is not None
        or invitation.expires_at <= now
        or not invitation.organization.is_active
    ):
        raise ValidationError({"token": "This invitation is invalid or has expired."})

    if user is None:
        existing_user = User.objects.filter(email__iexact=invitation.email).first()
        if existing_user is not None:
            raise ValidationError(
                {"token": "Sign in with the invited email to accept this invitation."}
            )
        if not password or not display_name:
            raise ValidationError({"detail": "A name and password are required."})
        user = User.objects.create_user(
            email=invitation.email, password=password, display_name=display_name
        )
    elif user.email.lower() != invitation.email.lower():
        raise ValidationError(
            {"token": "Sign in with the email address this invitation targets."}
        )

    membership, created = Membership.objects.get_or_create(
        organization=invitation.organization,
        user=user,
        defaults={"role": invitation.role, "is_active": True},
    )
    if not created:
        if not membership.is_active:
            membership.is_active = True
            membership.role = invitation.role
            membership.save(update_fields=["is_active", "role"])
        else:
            raise ValidationError(
                {"token": "You are already a member of this organization."}
            )
    invitation.accepted_at = now
    invitation.save(update_fields=["accepted_at"])
    return membership
