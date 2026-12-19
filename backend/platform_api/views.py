from django.conf import settings
from django.db import connection
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from redis import Redis


@require_GET
def health(_request):
    return JsonResponse({"status": "ok", "service": "ticketgrid-api"})


@require_GET
def readiness(_request):
    connection.ensure_connection()
    Redis.from_url(settings.REDIS_URL, socket_connect_timeout=2).ping()
    return JsonResponse({"status": "ready", "service": "ticketgrid-api"})
