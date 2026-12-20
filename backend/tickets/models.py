from django.conf import settings
from django.db import models

from organizations.models import MembershipRole, Organization, Team


class TicketStatus(models.TextChoices):
    NEW = "new", "New"
    OPEN = "open", "Open"
    IN_PROGRESS = "in_progress", "In Progress"
    WAITING_FOR_CUSTOMER = "waiting_for_customer", "Waiting for Customer"
    RESOLVED = "resolved", "Resolved"
    CLOSED = "closed", "Closed"


class TicketPriority(models.TextChoices):
    LOW = "low", "Low"
    NORMAL = "normal", "Normal"
    HIGH = "high", "High"
    URGENT = "urgent", "Urgent"


DEFAULT_SLA_MINUTES = {
    TicketPriority.LOW: (480, 4320),
    TicketPriority.NORMAL: (240, 2880),
    TicketPriority.HIGH: (120, 1440),
    TicketPriority.URGENT: (60, 480),
}


DEFAULT_TRANSITIONS = {
    TicketStatus.NEW: [
        TicketStatus.OPEN,
        TicketStatus.IN_PROGRESS,
        TicketStatus.CLOSED,
    ],
    TicketStatus.OPEN: [
        TicketStatus.IN_PROGRESS,
        TicketStatus.WAITING_FOR_CUSTOMER,
        TicketStatus.RESOLVED,
        TicketStatus.CLOSED,
    ],
    TicketStatus.IN_PROGRESS: [
        TicketStatus.OPEN,
        TicketStatus.WAITING_FOR_CUSTOMER,
        TicketStatus.RESOLVED,
        TicketStatus.CLOSED,
    ],
    TicketStatus.WAITING_FOR_CUSTOMER: [
        TicketStatus.OPEN,
        TicketStatus.IN_PROGRESS,
        TicketStatus.RESOLVED,
        TicketStatus.CLOSED,
    ],
    TicketStatus.RESOLVED: [TicketStatus.OPEN, TicketStatus.CLOSED],
    TicketStatus.CLOSED: [TicketStatus.OPEN],
}
DEFAULT_TRANSITION_ROLES = [
    MembershipRole.AGENT,
    MembershipRole.TEAM_LEAD,
    MembershipRole.ORG_ADMIN,
]


def default_transition_roles():
    return list(DEFAULT_TRANSITION_ROLES)


class WorkflowTransition(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="ticket_transitions"
    )
    from_status = models.CharField(max_length=32, choices=TicketStatus.choices)
    to_status = models.CharField(max_length=32, choices=TicketStatus.choices)
    allowed_roles = models.JSONField(default=default_transition_roles)

    class Meta:
        ordering = ["from_status", "to_status"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "from_status", "to_status"],
                name="unique_org_workflow_transition",
            ),
            models.CheckConstraint(
                condition=~models.Q(from_status=models.F("to_status")),
                name="workflow_transition_changes_status",
            ),
        ]


class TicketActivity(models.Model):
    ticket = models.ForeignKey(
        "Ticket", on_delete=models.CASCADE, related_name="activities"
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="ticket_activities",
    )
    action = models.CharField(max_length=32)
    changes = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(
                fields=["ticket", "created_at"], name="ticket_activity_timeline"
            )
        ]


class TicketComment(models.Model):
    ticket = models.ForeignKey(
        "Ticket", on_delete=models.CASCADE, related_name="comments"
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="ticket_comments",
    )
    body = models.TextField(max_length=10000)
    is_internal = models.BooleanField(default=False)
    mentions = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True, related_name="mentioned_ticket_comments"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(
                fields=["ticket", "created_at"], name="ticket_comment_timeline"
            )
        ]


class TicketAttachment(models.Model):
    comment = models.ForeignKey(
        TicketComment, on_delete=models.CASCADE, related_name="attachments"
    )
    file = models.FileField(upload_to="ticket-attachments/%Y/%m/")
    original_name = models.CharField(max_length=255)
    content_type = models.CharField(max_length=120)
    size = models.PositiveIntegerField()
    uploaded_at = models.DateTimeField(auto_now_add=True)


class Notification(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="notifications"
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    ticket = models.ForeignKey(
        "Ticket", on_delete=models.CASCADE, related_name="notifications"
    )
    comment = models.ForeignKey(
        TicketComment,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    kind = models.CharField(max_length=32)
    message = models.CharField(max_length=240)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["recipient", "read_at", "created_at"], name="notification_inbox"
            )
        ]


class SLAPolicy(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="sla_policies"
    )
    priority = models.CharField(max_length=16, choices=TicketPriority.choices)
    response_minutes = models.PositiveIntegerField()
    resolution_minutes = models.PositiveIntegerField()
    is_enabled = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["priority"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "priority"], name="unique_org_sla_priority"
            ),
            models.CheckConstraint(
                condition=models.Q(response_minutes__gt=0)
                & models.Q(resolution_minutes__gt=0),
                name="sla_deadlines_positive",
            ),
        ]


class TicketSLA(models.Model):
    ticket = models.OneToOneField(
        "Ticket", on_delete=models.CASCADE, related_name="sla"
    )
    policy = models.ForeignKey(
        SLAPolicy, null=True, on_delete=models.SET_NULL, related_name="ticket_states"
    )
    response_due_at = models.DateTimeField(null=True, blank=True)
    resolution_due_at = models.DateTimeField(null=True, blank=True)
    first_response_at = models.DateTimeField(null=True, blank=True)
    resolution_completed_at = models.DateTimeField(null=True, blank=True)
    response_breached_at = models.DateTimeField(null=True, blank=True)
    resolution_breached_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(
                fields=["response_due_at", "resolution_due_at"],
                name="ticket_sla_deadlines",
            )
        ]


class SLAEscalation(models.Model):
    class Milestone(models.TextChoices):
        RESPONSE = "response", "Response"
        RESOLUTION = "resolution", "Resolution"

    ticket_sla = models.ForeignKey(
        TicketSLA, on_delete=models.CASCADE, related_name="escalations"
    )
    milestone = models.CharField(max_length=16, choices=Milestone.choices)
    breached_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["ticket_sla", "milestone"], name="unique_sla_escalation"
            )
        ]


class TicketCategory(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="ticket_categories"
    )
    name = models.CharField(max_length=100)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "name"], name="unique_ticket_category_per_org"
            )
        ]

    def __str__(self):
        return self.name


class Ticket(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="tickets"
    )
    title = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(
        max_length=32, choices=TicketStatus.choices, default=TicketStatus.NEW
    )
    priority = models.CharField(
        max_length=16, choices=TicketPriority.choices, default=TicketPriority.NORMAL
    )
    category = models.ForeignKey(
        TicketCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="tickets",
    )
    requester = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="requested_tickets",
    )
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="assigned_tickets",
    )
    team = models.ForeignKey(
        Team, null=True, blank=True, on_delete=models.SET_NULL, related_name="tickets"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)
    version = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["-updated_at", "-id"]
        indexes = [
            models.Index(
                fields=["organization", "status", "updated_at"],
                name="ticket_org_status_updated",
            ),
            models.Index(
                fields=["organization", "priority", "updated_at"],
                name="ticket_org_priority_updated",
            ),
            models.Index(
                fields=["organization", "assignee", "status"],
                name="ticket_org_assignee_status",
            ),
        ]

    def __str__(self):
        return f"TG-{self.pk:06d} · {self.title}"
