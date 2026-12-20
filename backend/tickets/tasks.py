from celery import shared_task
from django.db import OperationalError

from .sla import process_due_slas


@shared_task(
    bind=True,
    autoretry_for=(OperationalError,),
    retry_backoff=True,
    retry_backoff_max=300,
    retry_jitter=True,
    max_retries=5,
)
def monitor_sla_deadlines(self):
    return process_due_slas()
