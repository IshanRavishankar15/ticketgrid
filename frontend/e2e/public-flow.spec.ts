import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("public landing page links to account creation", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: /support work,?\s*clear from start to finish/i,
    }),
  ).toBeVisible();
  await expect(page.getByText("A collaborative service desk")).toBeVisible();
  await expect(page.getByText("Illustrative sample data")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create workspace", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("navigation", { name: "Footer navigation" }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", {
        name: "How to use",
        exact: true,
      }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: /Explore the user guide/ }).click();
  await expect(page).toHaveURL(/\/how-to-use$/);
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", {
        name: "How to use",
        exact: true,
      }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "How to use TicketGrid" }),
  ).toBeVisible();
  await expect(page.locator("header")).toHaveClass(/sticky/);
  await page.evaluate(() => window.scrollTo(0, 1000));
  const publicHeaderBottom = await page
    .locator("header")
    .evaluate((element) => element.getBoundingClientRect().bottom);
  const publicContentsTop = await page
    .getByRole("navigation", { name: "Guide contents" })
    .evaluate((element) => element.getBoundingClientRect().top);
  expect(publicContentsTop).toBeGreaterThanOrEqual(publicHeaderBottom);
  await expect(
    page.getByRole("link", { name: "Back to TicketGrid home" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: /Explore the user guide/ }).click();
  await page.getByRole("link", { name: "For requesters" }).click();
  await expect(page).toHaveURL(/\/how-to-use#requester$/);
  await expect(
    page.getByRole("heading", { name: "Submit a request and follow progress" }),
  ).toBeVisible();
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Create workspace" })
    .click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByLabel("Organization", { exact: true })).toBeVisible();
});

test("guide back routes signed-out visitors to the landing page", async ({
  page,
}) => {
  await page.goto("/how-to-use");
  await expect(
    page.getByRole("heading", { name: "How to use TicketGrid" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("guide navigation is available on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/how-to-use");
  await expect(
    page.getByRole("heading", { name: "How to use TicketGrid" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Guide contents" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Guide contents" }),
  ).toHaveClass(/lg:top-24/);
  await expect(
    page.getByRole("navigation", { name: "Guide contents" }),
  ).toHaveClass(/lg:max-h-\[calc\(100vh-6rem\)\]/);
  await expect(
    page.getByRole("link", { name: "Create workspace" }),
  ).toBeVisible();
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
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/workspace/${slug}/tickets`);
  await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Mobile workspace navigation" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Help", exact: true }).click();
  await expect(page).toHaveURL(/\/how-to-use$/);
  await expect(
    page.getByRole("heading", { name: "How to use TicketGrid" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Mobile workspace navigation" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Workspace navigation" }),
  ).toHaveCount(0);
  await expect(
    page.locator(`summary[aria-label="Profile menu for Taylor"]`),
  ).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(
    page.getByRole("navigation", { name: "Workspace navigation" }),
  ).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 1000));
  const workspaceHeaderBottom = await page
    .locator("header")
    .evaluate((element) => element.getBoundingClientRect().bottom);
  const workspaceContentsTop = await page
    .getByRole("navigation", { name: "Guide contents" })
    .evaluate((element) => element.getBoundingClientRect().top);
  expect(workspaceContentsTop).toBeGreaterThanOrEqual(workspaceHeaderBottom);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(new RegExp(`/workspace/${slug}$`));

  const directGuidePage = await page.context().newPage();
  await directGuidePage.setViewportSize({ width: 390, height: 844 });
  await directGuidePage.goto("/how-to-use");
  await expect(
    directGuidePage.getByRole("heading", { name: "How to use TicketGrid" }),
  ).toBeVisible();
  await expect(
    directGuidePage.getByRole("navigation", { name: "Guide contents" }),
  ).toHaveClass(/lg:top-24/);
  await expect(
    directGuidePage.getByRole("navigation", {
      name: "Mobile workspace navigation",
    }),
  ).toHaveCount(0);
  await expect(
    directGuidePage.locator('summary[aria-label="Profile menu for Taylor"]'),
  ).toBeVisible();
  await directGuidePage.getByRole("button", { name: "Back" }).click();
  await expect(directGuidePage).toHaveURL(new RegExp(`/workspace/${slug}$`));
  await directGuidePage.close();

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

  await page.getByRole("link", { name: "People & Teams" }).click();
  await expect(
    page.getByRole("link", { name: "People & Teams" }),
  ).toHaveAttribute("aria-current", "page");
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
  await page.getByRole("link", { name: "Workflow Rules" }).click();
  await expect(
    page.getByRole("heading", { name: "Workflow Rules" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "← Workspace" })).toHaveCount(0);

  await page.locator('summary[aria-label="Profile menu for Taylor"]').click();
  await expect(page.getByText("Taylor", { exact: true })).toBeVisible();
  await expect(
    page.locator('summary[aria-label="Profile menu for Taylor"] + div'),
  ).toHaveClass(/w-32/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(ticketUrl);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill("Secure-E2E-Password-123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`/workspace/${slug}$`));
  await expect(page.getByRole("heading", { name: organization })).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp(`/workspace/${slug}$`));
  await page.goto("/login");
  await expect(page).toHaveURL(new RegExp(`/workspace/${slug}$`));
  await page.goto("/register");
  await expect(page).toHaveURL(new RegExp(`/workspace/${slug}$`));
});
