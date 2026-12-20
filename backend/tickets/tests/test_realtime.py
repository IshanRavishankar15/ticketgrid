import pytest
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.test import Client

from accounts.models import User
from organizations.models import Membership, MembershipRole
from organizations.services import create_organization
from ticketgrid.asgi import application
from tickets.models import Ticket


@pytest.mark.django_db(transaction=True)
def test_ticket_websocket_requires_session_and_ticket_access():
    admin = User.objects.create_user(
        email="ws-admin@example.com",
        password="Secure-Password-123!",
        display_name="WS Admin",
    )
    requester = User.objects.create_user(
        email="ws-requester@example.com",
        password="Secure-Password-123!",
        display_name="WS Requester",
    )
    outsider = User.objects.create_user(
        email="ws-outsider@example.com",
        password="Secure-Password-123!",
        display_name="WS Outsider",
    )
    organization = create_organization(name="Realtime Desk", creator=admin)
    Membership.objects.create(
        organization=organization, user=requester, role=MembershipRole.REQUESTER
    )
    ticket = Ticket.objects.create(
        organization=organization,
        requester=requester,
        title="Realtime",
        description="Test events",
    )
    path = f"/ws/orgs/{organization.slug}/tickets/{ticket.id}/"
    session_client = Client()
    session_client.force_login(requester)
    cookie = session_client.cookies["sessionid"].value
    outsider_client = Client()
    outsider_client.force_login(outsider)
    outsider_cookie = outsider_client.cookies["sessionid"].value

    async def verify():
        anonymous = WebsocketCommunicator(
            application, path, headers=[(b"origin", b"http://localhost:3000")]
        )
        connected, _ = await anonymous.connect()
        assert not connected

        authorized = WebsocketCommunicator(
            application,
            path,
            headers=[
                (b"origin", b"http://localhost:3000"),
                (b"cookie", f"sessionid={cookie}".encode()),
            ],
        )
        connected, _ = await authorized.connect()
        assert connected
        layer = get_channel_layer()
        await layer.group_send(
            f"ticket.{organization.id}.{ticket.id}",
            {"type": "ticket.event", "event": "ticket.comment"},
        )
        assert await authorized.receive_json_from() == {"type": "ticket.comment"}
        await authorized.disconnect()

        forbidden = WebsocketCommunicator(
            application,
            path,
            headers=[
                (b"origin", b"http://localhost:3000"),
                (b"cookie", f"sessionid={outsider_cookie}".encode()),
            ],
        )
        connected, _ = await forbidden.connect()
        assert not connected

    async_to_sync(verify)()
