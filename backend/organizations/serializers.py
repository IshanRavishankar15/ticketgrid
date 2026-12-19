from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.text import slugify
from rest_framework import serializers

from .models import (
    Invitation,
    Membership,
    MembershipRole,
    Organization,
    Team,
    TeamMembership,
)


class OrganizationSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source="current_membership.role", read_only=True)

    class Meta:
        model = Organization
        fields = ["id", "name", "slug", "role", "created_at"]
        read_only_fields = ["id", "slug", "role", "created_at"]


class OrganizationCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=160, trim_whitespace=True)

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter an organization name.")
        return value.strip()


class OrganizationUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ["name"]

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter an organization name.")
        return value.strip()


class MemberSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    display_name = serializers.CharField(source="user.display_name", read_only=True)

    class Meta:
        model = Membership
        fields = [
            "id",
            "user_id",
            "email",
            "display_name",
            "role",
            "is_active",
            "joined_at",
        ]
        read_only_fields = [
            "id",
            "user_id",
            "email",
            "display_name",
            "is_active",
            "joined_at",
        ]


class MemberRoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Membership
        fields = ["role"]


class TeamSerializer(serializers.ModelSerializer):
    member_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Team
        fields = ["id", "name", "slug", "description", "member_count", "created_at"]
        read_only_fields = ["id", "slug", "member_count", "created_at"]

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter a team name.")
        return value.strip()

    def create(self, validated_data):
        organization = self.context["organization"]
        base = slugify(validated_data["name"])[:120] or "team"
        slug = base
        suffix = 2
        while Team.objects.filter(organization=organization, slug=slug).exists():
            slug = f"{base[:130]}-{suffix}"
            suffix += 1
        return Team.objects.create(
            organization=organization, slug=slug, **validated_data
        )


class TeamMemberSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.pk", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    display_name = serializers.CharField(source="user.display_name", read_only=True)
    role = serializers.SerializerMethodField()

    class Meta:
        model = TeamMembership
        fields = ["id", "user_id", "email", "display_name", "role", "added_at"]
        read_only_fields = fields

    def get_role(self, obj):
        if hasattr(obj, "user_role"):
            return obj.user_role
        membership = obj.user.memberships.filter(
            organization=obj.team.organization, is_active=True
        ).first()
        return membership.role if membership else None


class AddTeamMemberSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()


class InvitationCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=MembershipRole.choices)

    def validate_email(self, value):
        return value.strip().lower()


class InvitationSerializer(serializers.ModelSerializer):
    invited_by_name = serializers.CharField(
        source="invited_by.display_name", read_only=True
    )

    class Meta:
        model = Invitation
        fields = [
            "id",
            "email",
            "role",
            "invited_by_name",
            "created_at",
            "expires_at",
            "accepted_at",
            "revoked_at",
        ]
        read_only_fields = fields


class InvitationAcceptSerializer(serializers.Serializer):
    token = serializers.CharField()
    display_name = serializers.CharField(
        max_length=120, required=False, allow_blank=False
    )
    password = serializers.CharField(
        write_only=True, required=False, trim_whitespace=False
    )

    def validate(self, attrs):
        if self.context["request"].user.is_anonymous:
            if not attrs.get("display_name") or not attrs.get("password"):
                raise serializers.ValidationError(
                    "A name and password are required to create an account."
                )
            try:
                validate_password(attrs["password"])
            except DjangoValidationError as error:
                raise serializers.ValidationError(
                    {"password": list(error.messages)}
                ) from error
            attrs["display_name"] = attrs["display_name"].strip()
        return attrs
