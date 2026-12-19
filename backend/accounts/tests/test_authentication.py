import re

import pytest
from django.core import mail
from django.test import Client, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User
from organizations.models import Membership, MembershipRole

pytestmark = pytest.mark.django_db


def registration_data(**overrides):
    return {
        "email": "owner@example.com",
        "password": "Stronger-Pass-123!",
        "display_name": "Taylor Owner",
        "organization_name": "Example Support",
        **overrides,
    }


def test_register_creates_user_workspace_and_admin_membership():
    client = APIClient()
    response = client.post(reverse("register"), registration_data(), format="json")

    assert response.status_code == 201
    user = User.objects.get(email="owner@example.com")
    membership = Membership.objects.get(user=user)
    assert membership.role == MembershipRole.ORG_ADMIN
    assert membership.organization.name == "Example Support"
    assert (
        response.data["user"]["organizations"][0]["slug"]
        == membership.organization.slug
    )
    assert client.get(reverse("current-user")).status_code == 200


def test_registration_rejects_duplicate_email_case_insensitively():
    User.objects.create_user(
        email="owner@example.com", password="Stronger-Pass-123!", display_name="Owner"
    )
    response = APIClient().post(
        reverse("register"), registration_data(email="OWNER@EXAMPLE.COM"), format="json"
    )

    assert response.status_code == 400


def test_csrf_cookie_is_required_for_anonymous_registration():
    client = Client(enforce_csrf_checks=True)
    client.get(reverse("csrf-token"))
    response = client.post(
        reverse("register"),
        registration_data(),
        content_type="application/json",
    )
    assert response.status_code == 403

    token = client.cookies["csrftoken"].value
    response = client.post(
        reverse("register"),
        registration_data(),
        content_type="application/json",
        HTTP_X_CSRFTOKEN=token,
    )
    assert response.status_code == 201


def test_login_logout_and_case_insensitive_email():
    client = APIClient()
    client.post(reverse("register"), registration_data(), format="json")
    client.post(reverse("logout"), {}, format="json")

    response = client.post(
        reverse("login"),
        {"email": "OWNER@EXAMPLE.COM", "password": "Stronger-Pass-123!"},
        format="json",
    )
    assert response.status_code == 200
    assert client.get(reverse("current-user")).status_code == 200
    assert client.post(reverse("logout"), {}, format="json").status_code == 204
    assert client.get(reverse("current-user")).status_code == 403


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
def test_password_reset_is_non_enumerating_and_accepts_valid_token():
    user = User.objects.create_user(
        email="owner@example.com", password="Stronger-Pass-123!", display_name="Owner"
    )
    client = APIClient()
    unknown = client.post(
        reverse("password-reset"), {"email": "missing@example.com"}, format="json"
    )
    known = client.post(reverse("password-reset"), {"email": user.email}, format="json")

    assert unknown.status_code == known.status_code == 200
    assert unknown.data == known.data
    assert len(mail.outbox) == 1
    uid, token = re.search(r"uid=([^&]+)&token=([^\s]+)", mail.outbox[0].body).groups()
    reset = client.post(
        reverse("password-reset-confirm"),
        {"uid": uid, "token": token, "new_password": "New-Stronger-456!"},
        format="json",
    )

    assert reset.status_code == 200
    user.refresh_from_db()
    assert user.check_password("New-Stronger-456!")
