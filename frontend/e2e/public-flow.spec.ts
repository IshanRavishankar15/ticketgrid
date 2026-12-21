import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("public landing page links to account creation", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: /good support starts with shared context/i,
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByLabel("Organization", { exact: true })).toBeVisible();
});

test("registration form exposes its required fields", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByLabel("Work email")).toBeVisible();
  await expect(page.getByLabel("Organization", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
});

test("an admin can register, create a ticket, collaborate, and update its workflow", async ({
  page,
}) => {
  const suffix = randomUUID().slice(0, 8);
  const organization = `E2E Desk ${suffix}`;
  const email = `e2e-${suffix}@example.test`;
  const title = `VPN access request ${suffix}`;
  const comment = `I am reviewing this request ${suffix}.`;

  await page.goto("/register");
  await page.getByLabel("Your name").fill("Taylor E2E");
  await page.getByLabel("Organization", { exact: true }).fill(organization);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill("Secure-E2E-Password-123!");
  await page.getByRole("button", { name: "Create workspace" }).click();

  await expect(page).toHaveURL(/\/workspace\/[^/]+$/);
  const slug = new URL(page.url()).pathname.split("/").at(-1);
  expect(slug).toBeTruthy();
  await expect(page.getByRole("heading", { name: organization })).toBeVisible();
  const notificationsToggle = page.locator(
    'summary[aria-label="Notifications"]',
  );
  await expect(notificationsToggle).toBeVisible();
  await notificationsToggle.click();
  await expect(page.getByText("Recent activity")).toBeVisible();
  await notificationsToggle.click();
  await page.getByRole("link", { name: "Open ticket queue" }).click();

  await page.getByRole("button", { name: "Create ticket" }).click();
  await page.getByPlaceholder("What do you need help with?").fill(title);
  await page
    .getByPlaceholder("Add the details someone needs to help…")
    .fill("A new teammate needs secure VPN access.");
  await page.locator('form select[name="priority"]').selectOption("high");
  await page
    .getByRole("button", { name: "Create ticket", exact: true })
    .last()
    .click();

  await expect(page).toHaveURL(new RegExp(`/workspace/${slug}/tickets/\\d+$`));
  const ticketUrl = page.url();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.getByRole("link", { name: /all tickets/i }).click();
  await page.getByLabel("Filter by assignment").selectOption("unassigned");
  await expect(
    page.getByRole("link", { name: new RegExp(title) }),
  ).toBeVisible();
  await page.getByLabel("Sort tickets").selectOption("title");
  await expect(page.getByLabel("Sort tickets")).toHaveValue("title");
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await page.getByLabel("Assignee").selectOption({ label: "Taylor E2E" });
  await expect(page.getByLabel("Assignee")).not.toHaveValue("");
  await page.getByLabel("Write a comment").fill(comment);
  await page.getByRole("button", { name: "Send comment" }).click();
  await expect(page.getByText(comment)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send comment" }),
  ).toBeVisible();
  const internalNoteToggle = page.getByLabel(
    "Internal note (visible to support members)",
  );
  await internalNoteToggle.check();
  await expect(internalNoteToggle).toBeChecked();
  const internalNote = `Reviewed the access request ${suffix}.`;
  await page.getByLabel("Write a comment").fill(internalNote);
  await page.getByRole("button", { name: "Add internal note" }).click();
  await expect(page.getByText(internalNote)).toBeVisible();

  await page.getByLabel("Status").selectOption("open");
  await expect(page.getByLabel("Status")).toHaveValue("open");
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByText("1", { exact: true }).first()).toBeVisible();

  await page.getByRole("link", { name: "People & teams" }).click();
  const team = `Service Desk ${suffix}`;
  await page.getByPlaceholder("Team name").fill(team);
  await page
    .getByPlaceholder("Short description (optional)")
    .fill("Handles internal access requests.");
  await page.getByRole("button", { name: "Create team" }).click();
  await expect(page.getByRole("heading", { name: team })).toBeVisible();

  const invitedEmail = `agent-${suffix}@example.test`;
  await page.getByLabel("Email address").fill(invitedEmail);
  await page.getByLabel("Invited role").selectOption("agent");
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(invitedEmail)).toBeVisible();

  await page.locator('summary[aria-label="Profile menu for Taylor"]').click();
  await expect(page.getByText("Taylor", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(ticketUrl);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill("Secure-E2E-Password-123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`/workspace/${slug}$`));
  await expect(page.getByRole("heading", { name: organization })).toBeVisible();
});
