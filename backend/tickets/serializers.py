from rest_framework import serializers

from organizations.models import Membership, MembershipRole

from .models import Ticket, TicketCategory, TicketStatus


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
        ]
        extra_kwargs = {"description": {"trim_whitespace": False}}

    def get_key(self, obj):
        return f"TG-{obj.pk:06d}"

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
        transitions = {
            TicketStatus.NEW: {
                TicketStatus.OPEN,
                TicketStatus.IN_PROGRESS,
                TicketStatus.CLOSED,
            },
            TicketStatus.OPEN: {
                TicketStatus.IN_PROGRESS,
                TicketStatus.WAITING_FOR_CUSTOMER,
                TicketStatus.RESOLVED,
                TicketStatus.CLOSED,
            },
            TicketStatus.IN_PROGRESS: {
                TicketStatus.OPEN,
                TicketStatus.WAITING_FOR_CUSTOMER,
                TicketStatus.RESOLVED,
                TicketStatus.CLOSED,
            },
            TicketStatus.WAITING_FOR_CUSTOMER: {
                TicketStatus.OPEN,
                TicketStatus.IN_PROGRESS,
                TicketStatus.RESOLVED,
                TicketStatus.CLOSED,
            },
            TicketStatus.RESOLVED: {TicketStatus.OPEN, TicketStatus.CLOSED},
            TicketStatus.CLOSED: {TicketStatus.OPEN},
        }
        if value != current and value not in transitions[current]:
            raise serializers.ValidationError("That status transition is not allowed.")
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
