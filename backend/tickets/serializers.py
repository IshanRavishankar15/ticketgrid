from rest_framework import serializers

from organizations.models import Membership, MembershipRole

from .models import (
    Notification,
    SLAPolicy,
    Ticket,
    TicketActivity,
    TicketCategory,
    TicketComment,
    TicketPriority,
    TicketSLA,
    TicketStatus,
    WorkflowTransition,
)


class TicketCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = TicketCategory
        fields = ["id", "name", "is_active"]
        read_only_fields = ["id"]

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter a category name.")
        organization = self.context["organization"]
        if (
            TicketCategory.objects.filter(organization=organization, name__iexact=value)
            .exclude(pk=getattr(self.instance, "pk", None))
            .exists()
        ):
            raise serializers.ValidationError(
                "A category with this name already exists."
            )
        return value


class TicketSerializer(serializers.ModelSerializer):
    key = serializers.SerializerMethodField()
    requester_name = serializers.CharField(
        source="requester.display_name", read_only=True
    )
    requester_email = serializers.EmailField(source="requester.email", read_only=True)
    assignee_name = serializers.CharField(
        source="assignee.display_name", read_only=True, allow_null=True
    )
    assignee_email = serializers.EmailField(
        source="assignee.email", read_only=True, allow_null=True
    )
    category_name = serializers.CharField(
        source="category.name", read_only=True, allow_null=True
    )
    team_name = serializers.CharField(
        source="team.name", read_only=True, allow_null=True
    )
    expected_version = serializers.IntegerField(
        write_only=True, required=False, min_value=1
    )
    sla = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = [
            "id",
            "key",
            "title",
            "description",
            "status",
            "priority",
            "category",
            "category_name",
            "requester",
            "requester_name",
            "requester_email",
            "assignee",
            "assignee_name",
            "assignee_email",
            "team",
            "team_name",
            "created_at",
            "updated_at",
            "resolved_at",
            "version",
            "sla",
            "expected_version",
        ]
        read_only_fields = [
            "id",
            "key",
            "requester",
            "requester_name",
            "requester_email",
            "assignee_name",
            "assignee_email",
            "category_name",
            "team_name",
            "created_at",
            "updated_at",
            "resolved_at",
            "version",
        ]
        extra_kwargs = {"description": {"trim_whitespace": False}}

    def get_key(self, obj):
        return f"TG-{obj.pk:06d}"

    def get_sla(self, obj):
        try:
            state = obj.sla
        except TicketSLA.DoesNotExist:
            return None
        return TicketSLASerializer(state).data

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter a title.")
        return value

    def validate_description(self, value):
        if not value.strip():
            raise serializers.ValidationError("Describe the request.")
        return value.strip()

    def validate_status(self, value):
        current = self.instance.status if self.instance else TicketStatus.NEW
        if value != current:
            membership = self.context["membership"]
            transition = WorkflowTransition.objects.filter(
                organization=self.context["organization"],
                from_status=current,
                to_status=value,
            ).first()
            if transition is None:
                raise serializers.ValidationError(
                    "That status transition is not allowed by this workspace."
                )
            if membership.role not in transition.allowed_roles:
                raise serializers.ValidationError(
                    "Your role cannot make that status transition."
                )
        return value

    def validate_category(self, category):
        if category and (
            category.organization_id != self.context["organization"].id
            or not category.is_active
        ):
            raise serializers.ValidationError(
                "Choose an active category in this workspace."
            )
        return category

    def validate_assignee(self, assignee):
        if (
            assignee
            and not Membership.objects.filter(
                organization=self.context["organization"], user=assignee, is_active=True
            )
            .exclude(role=MembershipRole.REQUESTER)
            .exists()
        ):
            raise serializers.ValidationError(
                "The assignee must be an active support member in this workspace."
            )
        return assignee

    def validate_team(self, team):
        if team and team.organization_id != self.context["organization"].id:
            raise serializers.ValidationError("Choose a team in this workspace.")
        return team

    def validate(self, attrs):
        if attrs.get("assignee") and attrs.get("team"):
            if not Membership.objects.filter(
                organization=self.context["organization"],
                user=attrs["assignee"],
                is_active=True,
            ).exists():
                raise serializers.ValidationError(
                    {"assignee": "The assignee must be an active workspace member."}
                )
        return attrs


class TicketCreateSerializer(TicketSerializer):
    class Meta(TicketSerializer.Meta):
        read_only_fields = TicketSerializer.Meta.read_only_fields + ["status"]


class WorkflowTransitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkflowTransition
        fields = ["from_status", "to_status", "allowed_roles"]

    def validate(self, attrs):
        if attrs.get("from_status") == attrs.get("to_status"):
            raise serializers.ValidationError("A transition must change the status.")
        roles = attrs.get("allowed_roles", [])
        valid_roles = {
            choice
            for choice, _label in MembershipRole.choices
            if choice != MembershipRole.REQUESTER
        }
        if (
            not roles
            or len(set(roles)) != len(roles)
            or not set(roles).issubset(valid_roles)
        ):
            raise serializers.ValidationError(
                {"allowed_roles": "Choose one or more support roles."}
            )
        return attrs


class WorkflowUpdateSerializer(serializers.Serializer):
    transitions = WorkflowTransitionSerializer(many=True)

    def validate_transitions(self, transitions):
        pairs = [(item["from_status"], item["to_status"]) for item in transitions]
        if len(pairs) != len(set(pairs)):
            raise serializers.ValidationError("Each status pair can appear only once.")
        return transitions


class TicketActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(
        source="actor.display_name", read_only=True, allow_null=True
    )

    class Meta:
        model = TicketActivity
        fields = ["id", "action", "changes", "actor_name", "created_at"]


class TicketAttachmentSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        from .models import TicketAttachment

        model = TicketAttachment
        fields = ["id", "original_name", "content_type", "size", "url", "uploaded_at"]

    def get_url(self, obj):
        request = self.context.get("request")
        from django.urls import reverse

        path = reverse(
            "ticket-attachment-download",
            kwargs={
                "slug": self.context["slug"],
                "attachment_id": obj.id,
            },
        )
        return request.build_absolute_uri(path) if request else path


class TicketCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.display_name", read_only=True)
    attachments = TicketAttachmentSerializer(many=True, read_only=True)
    mentioned_user_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), write_only=True, required=False
    )

    class Meta:
        model = TicketComment
        fields = [
            "id",
            "author",
            "author_name",
            "body",
            "is_internal",
            "mentions",
            "mentioned_user_ids",
            "attachments",
            "created_at",
        ]
        read_only_fields = ["id", "author", "mentions", "attachments", "created_at"]

    def validate_body(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Write a comment before posting.")
        return value


class NotificationSerializer(serializers.ModelSerializer):
    ticket_key = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            "id",
            "kind",
            "message",
            "ticket",
            "ticket_key",
            "created_at",
            "read_at",
        ]
        read_only_fields = fields

    def get_ticket_key(self, obj):
        return f"TG-{obj.ticket_id:06d}"


class SLAPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = SLAPolicy
        fields = ["priority", "response_minutes", "resolution_minutes", "is_enabled"]

    def validate_response_minutes(self, value):
        if not 1 <= value <= 43200:
            raise serializers.ValidationError(
                "Choose a response target from 1 minute to 30 days."
            )
        return value

    def validate_resolution_minutes(self, value):
        if not 1 <= value <= 43200:
            raise serializers.ValidationError(
                "Choose a resolution target from 1 minute to 30 days."
            )
        return value


class SLASettingsSerializer(serializers.Serializer):
    policies = SLAPolicySerializer(many=True)

    def validate_policies(self, policies):
        priorities = [item["priority"] for item in policies]
        expected = {choice for choice, _label in TicketPriority.choices}
        if len(priorities) != len(set(priorities)) or set(priorities) != expected:
            raise serializers.ValidationError(
                "Provide exactly one policy for every priority."
            )
        if any(
            item["response_minutes"] > item["resolution_minutes"] for item in policies
        ):
            raise serializers.ValidationError(
                "A response target must not exceed its resolution target."
            )
        return policies


class TicketSLASerializer(serializers.ModelSerializer):
    response_breached = serializers.SerializerMethodField()
    resolution_breached = serializers.SerializerMethodField()

    class Meta:
        model = TicketSLA
        fields = [
            "response_due_at",
            "resolution_due_at",
            "first_response_at",
            "resolution_completed_at",
            "response_breached_at",
            "resolution_breached_at",
            "response_breached",
            "resolution_breached",
        ]

    def get_response_breached(self, obj):
        return obj.response_breached_at is not None

    def get_resolution_breached(self, obj):
        return obj.resolution_breached_at is not None
