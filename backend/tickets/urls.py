from django.urls import path

from .views import (
    CategoryCollectionView,
    CategoryDetailView,
    TicketCollectionView,
    TicketDetailView,
)

urlpatterns = [
    path("orgs/<slug:slug>/tickets/", TicketCollectionView.as_view(), name="tickets"),
    path(
        "orgs/<slug:slug>/tickets/<int:ticket_id>/",
        TicketDetailView.as_view(),
        name="ticket-detail",
    ),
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
