from django.urls import path

from .views import (
    CategoryCollectionView,
    CategoryDetailView,
    NotificationCollectionView,
    NotificationReadView,
    SLASettingsView,
    TicketActivityView,
    TicketAnalyticsView,
    TicketAttachmentDownloadView,
    TicketClaimView,
    TicketCollectionView,
    TicketCommentView,
    TicketDetailView,
    WorkflowView,
)

urlpatterns = [
    path(
        "orgs/<slug:slug>/analytics/",
        TicketAnalyticsView.as_view(),
        name="ticket-analytics",
    ),
    path("orgs/<slug:slug>/tickets/", TicketCollectionView.as_view(), name="tickets"),
    path(
        "orgs/<slug:slug>/tickets/<int:ticket_id>/",
        TicketDetailView.as_view(),
        name="ticket-detail",
    ),
    path(
        "orgs/<slug:slug>/tickets/<int:ticket_id>/claim/",
        TicketClaimView.as_view(),
        name="ticket-claim",
    ),
    path(
        "orgs/<slug:slug>/tickets/<int:ticket_id>/activity/",
        TicketActivityView.as_view(),
        name="ticket-activity",
    ),
    path(
        "orgs/<slug:slug>/tickets/<int:ticket_id>/comments/",
        TicketCommentView.as_view(),
        name="ticket-comments",
    ),
    path(
        "orgs/<slug:slug>/attachments/<int:attachment_id>/download/",
        TicketAttachmentDownloadView.as_view(),
        name="ticket-attachment-download",
    ),
    path(
        "orgs/<slug:slug>/notifications/",
        NotificationCollectionView.as_view(),
        name="notifications",
    ),
    path(
        "orgs/<slug:slug>/notifications/<int:notification_id>/read/",
        NotificationReadView.as_view(),
        name="notification-read",
    ),
    path(
        "orgs/<slug:slug>/workflow/",
        WorkflowView.as_view(),
        name="organization-workflow",
    ),
    path("orgs/<slug:slug>/sla/", SLASettingsView.as_view(), name="organization-sla"),
    path(
        "orgs/<slug:slug>/categories/",
        CategoryCollectionView.as_view(),
        name="ticket-categories",
    ),
    path(
        "orgs/<slug:slug>/categories/<int:category_id>/",
        CategoryDetailView.as_view(),
        name="ticket-category-detail",
    ),
]
