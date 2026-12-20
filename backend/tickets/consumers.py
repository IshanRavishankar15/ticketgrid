from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from organizations.models import Membership, MembershipRole, Organization
from tickets.models import Ticket


class TicketConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        authorized = await self.can_access_ticket(user.pk)
        if not authorized:
            await self.close(code=4403)
            return
        self.group_name = f"ticket.{self.organization_id}.{self.ticket_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    @database_sync_to_async
    def can_access_ticket(self, user_id):
        organization = Organization.objects.filter(
            slug=self.scope["url_route"]["kwargs"]["slug"], is_active=True
        ).first()
        if organization is None:
            return False
        membership = Membership.objects.filter(
            organization=organization, user_id=user_id, is_active=True
        ).first()
        if membership is None:
            return False
        ticket = Ticket.objects.filter(
            organization=organization,
            pk=self.scope["url_route"]["kwargs"]["ticket_id"],
            archived_at__isnull=True,
        ).first()
        if ticket is None or (
            membership.role == MembershipRole.REQUESTER
            and ticket.requester_id != user_id
        ):
            return False
        self.organization_id = organization.id
        self.ticket_id = ticket.id
        return True

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def ticket_event(self, event):
        await self.send_json({"type": event["event"]})
