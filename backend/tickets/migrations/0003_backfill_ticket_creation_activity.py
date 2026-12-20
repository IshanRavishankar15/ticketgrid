from django.db import migrations


def backfill_creation_activity(apps, schema_editor):
    Ticket = apps.get_model("tickets", "Ticket")
    Activity = apps.get_model("tickets", "TicketActivity")
    batch = []
    for ticket in Ticket.objects.all().iterator():
        if not Activity.objects.filter(ticket_id=ticket.pk).exists():
            batch.append(
                Activity(
                    ticket_id=ticket.pk,
                    actor_id=ticket.requester_id,
                    action="created",
                    changes={"status": {"to": ticket.status}},
                    created_at=ticket.created_at,
                )
            )
        if len(batch) >= 500:
            Activity.objects.bulk_create(batch, ignore_conflicts=True)
            batch.clear()
    if batch:
        Activity.objects.bulk_create(batch, ignore_conflicts=True)


class Migration(migrations.Migration):
    dependencies = [
        ("tickets", "0002_ticket_version_ticketactivity_workflowtransition")
    ]

    operations = [
        migrations.RunPython(backfill_creation_activity, migrations.RunPython.noop)
    ]
