from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from organizations.models import Membership, MembershipRole, Organization, Team
from organizations.services import create_organization
from tickets.models import Ticket, TicketCategory, TicketComment, TicketStatus
from tickets.services import record_ticket_creation

DEMO_ORGANIZATION = "TicketGrid Demo"
DEMO_USERS = (
    ("admin@ticketgrid.local", "Avery Admin", MembershipRole.ORG_ADMIN),
    ("agent@ticketgrid.local", "Jordan Agent", MembershipRole.AGENT),
    ("lead@ticketgrid.local", "Morgan Lead", MembershipRole.TEAM_LEAD),
    ("requester@ticketgrid.local", "Casey Requester", MembershipRole.REQUESTER),
)
DEMO_TICKETS = (
    {
        "title": "VPN access for the new design team",
        "description": "Four new designers need access before Monday's onboarding.",
        "status": TicketStatus.NEW,
        "priority": "urgent",
        "assignee": None,
    },
    {
        "title": "Replace a damaged laptop charger",
        "description": "The USB-C charger at the support desk is frayed.",
        "status": TicketStatus.IN_PROGRESS,
        "priority": "normal",
        "assignee": "agent@ticketgrid.local",
    },
    {
        "title": "Access to the analytics workspace",
        "description": "Please add the finance team to the monthly reporting workspace.",
        "status": TicketStatus.WAITING_FOR_CUSTOMER,
        "priority": "high",
        "assignee": "agent@ticketgrid.local",
    },
    {
        "title": "Shared printer queue restored",
        "description": "The second-floor printer queue is available again.",
        "status": TicketStatus.RESOLVED,
        "priority": "low",
        "assignee": "lead@ticketgrid.local",
    },
)


class Command(BaseCommand):
    help = "Create or refresh a small, repeatable TicketGrid demonstration workspace."

    def add_arguments(self, parser):
        parser.add_argument(
            "--password",
            required=True,
            help="Password assigned only to demo accounts created by this command.",
        )

    @transaction.atomic
    def handle(self, *args, password, **options):
        if len(password) < 12:
            raise CommandError("The demo password must be at least 12 characters.")

        try:
            validate_password(password)
        except DjangoValidationError as error:
            raise CommandError(
                "The demo password does not meet password policy."
            ) from error

        users = {}
        for email, display_name, _role in DEMO_USERS:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={"display_name": display_name, "password": ""},
            )
            if created:
                user.set_password(password)
                user.save(update_fields=["password"])
            users[email] = user

        admin = users[DEMO_USERS[0][0]]
        organization = Organization.objects.filter(
            name=DEMO_ORGANIZATION, created_by=admin
        ).first()
        if organization is None:
            organization = create_organization(name=DEMO_ORGANIZATION, creator=admin)

        for email, _display_name, role in DEMO_USERS:
            Membership.objects.update_or_create(
                organization=organization,
                user=users[email],
                defaults={"role": role, "is_active": True},
            )

        support_team, _ = Team.objects.get_or_create(
            organization=organization,
            slug="service-desk",
            defaults={
                "name": "Service Desk",
                "description": "Internal requests and access support.",
            },
        )
        support_team.members.add(
            users["agent@ticketgrid.local"], users["lead@ticketgrid.local"]
        )
        category, _ = TicketCategory.objects.get_or_create(
            organization=organization,
            name="Access & accounts",
            defaults={"is_active": True},
        )

        for item in DEMO_TICKETS:
            assignee = users.get(item["assignee"]) if item["assignee"] else None
            ticket, created = Ticket.objects.get_or_create(
                organization=organization,
                title=item["title"],
                defaults={
                    "description": item["description"],
                    "status": item["status"],
                    "priority": item["priority"],
                    "requester": users["requester@ticketgrid.local"],
                    "assignee": assignee,
                    "team": support_team if assignee else None,
                    "category": category,
                    "resolved_at": timezone.now()
                    if item["status"] == TicketStatus.RESOLVED
                    else None,
                },
            )
            if created:
                record_ticket_creation(
                    ticket, actor=users["requester@ticketgrid.local"]
                )
            TicketComment.objects.get_or_create(
                ticket=ticket,
                author=users["requester@ticketgrid.local"],
                body="Thanks for the update. I have added the details needed to help.",
                defaults={"is_internal": False},
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo workspace ready: {organization.slug} "
                f"({len(DEMO_USERS)} accounts, {len(DEMO_TICKETS)} tickets)."
            )
        )
        self.stdout.write("New demo accounts use the password supplied to --password.")
