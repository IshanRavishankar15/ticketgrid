import pytest
from django.core.management import call_command

from accounts.models import User
from organizations.models import Membership, Organization, Team
from tickets.models import Ticket, TicketComment

pytestmark = pytest.mark.django_db


def test_demo_seed_is_repeatable_and_does_not_reset_existing_password():
    password = "Demo-Only-TicketGrid-2026!"
    call_command("seed_demo", password=password)
    admin = User.objects.get(email="admin@ticketgrid.local")
    admin.set_password("Previously-Set-Demo-Password-234!")
    admin.save(update_fields=["password"])

    call_command("seed_demo", password="Different-Demo-Password-567!")

    organization = Organization.objects.get(name="TicketGrid Demo", created_by=admin)
    assert User.objects.filter(email__endswith="@ticketgrid.local").count() == 4
    assert Membership.objects.filter(organization=organization).count() == 4
    assert Team.objects.filter(organization=organization).count() == 1
    assert Ticket.objects.filter(organization=organization).count() == 4
    assert TicketComment.objects.filter(ticket__organization=organization).count() == 4
    admin.refresh_from_db()
    assert admin.check_password("Previously-Set-Demo-Password-234!")
