# TicketGrid

TicketGrid is a collaborative service desk for organizations that need one place to receive requests, coordinate support work, communicate with requesters, and track service targets. It is a multi-tenant SaaS-style application built as a modular monolith, with role-aware workspaces and an API that enforces access rules on the server.

## What it does

- **Organizations and access:** Register an organization, invite colleagues, organize support teams, and manage membership roles. A person can have a different role in each organization.
- **Tickets and workflows:** Create, assign, claim, update, search, filter, sort, paginate, and archive tickets. Each ticket has a built-in status, priority, category, team, and assignee. Organization admins can configure allowed status transitions and role permissions.
- **Collaboration:** Keep public requester comments and private support notes in the ticket conversation. Mention workspace members, attach supported files, review the activity timeline, and receive in-app notifications.
- **Real-time updates:** Authorized ticket viewers receive WebSocket events and refresh the affected ticket, conversation, activity, and notification data.
- **Service levels:** Configure elapsed-time response and resolution targets by priority. Tickets show their deadlines and completion or breach state. Scheduled processing records overdue milestones and notifies support owners and workspace leads/admins.
- **Analytics:** Workspace dashboards report actual tenant-scoped ticket totals, status and priority distribution, support workload, SLA performance, and average resolution time. Requesters see data for their own tickets.
- **Concurrency and audit:** Ticket edits use version checks and return a conflict for stale updates. PostgreSQL row locks ensure one winner when agents claim an unassigned ticket. Successful mutations and activity records are committed together.

## Roles

| Role | Typical access |
| --- | --- |
| Requester | Create requests, view their own requests, comment publicly, and follow progress. |
| Support agent | View and manage support work, claim and assign tickets, and collaborate with internal notes. |
| Team lead | Work tickets and review team workload and SLA escalations. |
| Organization admin | Manage members, invitations, teams, organization settings, workflow rules, and SLA policies. |

Permissions are enforced by Django APIs and WebSocket authorization. Hiding a control in the interface is not the security boundary.

## Architecture

The browser uses the Next.js App Router interface and calls the Django REST API directly. Django owns sessions, CSRF checks, validation, tenant scoping, and business rules. PostgreSQL is the source of truth. Redis backs Channels and Celery; a Celery worker processes asynchronous tasks and Celery Beat schedules SLA scans.

```mermaid
flowchart LR
  Browser -->|HTTP, session cookie and CSRF| Web[Next.js]
  Browser -->|Authorized WebSocket| ASGI[Django ASGI and Channels]
  Web --> API[Django REST Framework]
  API --> DB[(PostgreSQL)]
  API --> Redis[(Redis)]
  ASGI --> Redis
  Worker[Celery worker] --> DB
  Worker --> Redis
  Beat[Celery Beat] --> Worker
```

The backend is a modular monolith with `accounts`, `organizations`, `tickets`, and `platform_api` Django apps. Tenant-owned data is scoped through organization memberships. Roles live on memberships rather than global user accounts. File metadata is stored in PostgreSQL; local development files live in a persistent Docker volume.

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : joins
  ORGANIZATION ||--o{ MEMBERSHIP : contains
  ORGANIZATION ||--o{ TEAM : defines
  TEAM ||--o{ TEAM_MEMBERSHIP : has
  ORGANIZATION ||--o{ TICKET : owns
  USER ||--o{ TICKET : requests
  USER o|--o{ TICKET : assigned
  TICKET ||--o{ TICKET_ACTIVITY : records
  TICKET ||--o{ TICKET_COMMENT : discusses
  TICKET_COMMENT ||--o{ TICKET_ATTACHMENT : includes
  TICKET ||--o| TICKET_SLA : tracks
  TICKET_SLA ||--o{ SLA_ESCALATION : escalates
  USER ||--o{ NOTIFICATION : receives
```

## Run locally

### Requirements

- Docker Desktop or Docker Engine with Docker Compose v2
- Git

Python, Node.js, PostgreSQL, Redis, Django, and Celery run in containers; no host runtime installation is required.

### Start the application

From the repository root, create the local environment file and start the stack:

```powershell
Copy-Item .env.example .env
docker compose up --build -d --wait
```

Open [http://localhost:3000](http://localhost:3000). Django exposes its health endpoint at [http://localhost:8000/api/health/](http://localhost:8000/api/health/) and its PostgreSQL/Redis readiness endpoint at [http://localhost:8000/api/ready/](http://localhost:8000/api/ready/). Compose runs migrations on backend startup. PostgreSQL, Redis, uploads, and frontend build data use named volumes.

Useful operations:

```sh
docker compose ps
docker compose logs -f backend frontend celery-worker celery-beat
docker compose down
```

`docker compose down` keeps named-volume data. `docker compose down -v` removes it; use that only when you intend to reset local application data.

### Seed a demo workspace

Once the services are healthy, create repeatable demonstration data with a throwaway password:

```sh
docker compose exec backend python manage.py seed_demo --password "Choose-a-throwaway-demo-password-123!"
```

This idempotent command creates or refreshes the TicketGrid Demo organization, a support team, category, four tickets in different states, and public comments. It creates four accounts when they do not exist:

| Email | Role in TicketGrid Demo |
| --- | --- |
| `admin@ticketgrid.local` | Organization admin |
| `agent@ticketgrid.local` | Support agent |
| `lead@ticketgrid.local` | Team lead |
| `requester@ticketgrid.local` | Requester |

The supplied password is set only on accounts created by the command; existing passwords are not changed. Do not reuse a personal or production password.

## User guide

### Create an account or sign in

Choose **Create workspace** on the landing page. Registration asks for your name, work email, organization name, and password; the creator becomes that organization’s admin. Existing users can sign in, sign out, request a password reset, and use the emailed reset link. In local development, reset and invitation links are printed in the backend logs:

```sh
docker compose logs -f backend
```

### Open a workspace

After signing in, open a workspace from the workspace chooser. If you belong to one organization, TicketGrid opens it directly. Users can belong to multiple organizations and hold different roles in each.

### Work with tickets

Open **Tickets** to search by ticket details, filter by status and priority, and (for support members) filter to unassigned tickets or tickets assigned to you. Use the sort menu to order by update time, creation time, title, priority, or status. List and Kanban views share the filters and pagination; each board column represents tickets on the current result page.

Select **Create ticket** to enter a title, description, and priority. Open a ticket to review its history and SLA deadlines. Support members can claim an unassigned ticket or set its status, priority, assignee, team, and category. Requesters can follow their own requests and add public replies. Support members can add internal notes, mention support colleagues, and attach PDF, TXT, PNG, or JPG files (up to 10 MB each).

Status changes are checked against the organization’s workflow rules. If another user changed a ticket after it was loaded, the API returns a conflict rather than silently replacing the newer values; the interface refreshes the ticket so the user can retry with current data.

### Manage people and settings

Organization admins can open **People & teams** to invite members, change roles, create teams, and manage team members. Invitations are single-use and expire after seven days. The local console email backend prints invitation links in backend logs; production email delivery is outside the local development configuration.

Admins can use **Workflow rules** to allow or block transitions between the six built-in statuses and choose the roles allowed to make each transition. **SLA policies** configures response and resolution targets by priority. Targets use elapsed UTC time (24 hours a day, seven days a week). Policy values are snapshotted for new tickets and tickets whose priority changes; existing deadlines are not silently rewritten when a policy is edited.

### Read dashboards and notifications

The workspace overview shows counts and charts calculated from authorized application data. Requester views are restricted to their own tickets. Notifications are available from the workspace navigation and are scoped to the signed-in member and organization.

## API and operational behavior

- Authentication endpoints: `/api/auth/csrf/`, `/api/auth/register/`, `/api/auth/login/`, `/api/auth/logout/`, `/api/auth/me/`, `/api/auth/profile/`, and password-reset request/confirmation routes.
- Organization resources are under `/api/orgs/{slug}/`; ticket list/detail routes are under `/api/orgs/{slug}/tickets/`.
- Ticket list supports `search`, `status`, `priority`, `assignee=me|unassigned`, `ordering`, and page-number pagination. Supported ordering fields are `updated_at`, `created_at`, `priority`, `status`, and `title` (prefix with `-` for descending order).
- Ticket updates include `expected_version`; stale versions return HTTP 409. Claim operations lock the ticket row in PostgreSQL.
- WebSockets use `/ws/orgs/{slug}/tickets/{id}/`. Events carry an event type; clients refetch REST data after authorized events.
- Celery Beat schedules SLA monitoring every minute. Processing locks ticket and SLA rows, retries transient database errors with bounded backoff, and uses a unique escalation constraint to prevent duplicates.
- Attachments are served through an authenticated download endpoint. Requesters cannot access internal notes or files attached to them.

## Tests and quality checks

Run the checks inside containers:

```sh
docker compose exec backend python manage.py check
docker compose exec backend python manage.py makemigrations --check --dry-run
docker compose exec backend ruff check .
docker compose exec backend ruff format --check .
docker compose exec backend pytest -q
docker compose exec frontend npm run lint
docker compose exec frontend npm run typecheck
docker compose exec frontend npm run format:check
docker compose exec frontend npm run test
docker compose exec frontend npm run build
docker compose --profile testing run --rm e2e
```

Backend tests include authentication and password reset, invitation lifecycle, tenant isolation, role authorization, workflow validation, stale update conflicts, comments and attachment permissions, WebSocket access and delivery, SLA policy behavior, and real simultaneous PostgreSQL ticket-claim and SLA-processing tests. Frontend tests cover accessible feedback states and authentication form validation/error behavior. Playwright tests exercise the landing and registration screens plus an end-to-end admin workflow through ticket creation, assignment filtering and sorting, collaboration, analytics, team/invitation management, sign-out, and sign-in.

## Configuration and scope

`.env.example` documents local settings. `.env` and secrets should not be committed. Local defaults use Django’s console email backend and local volume-backed attachments. A real deployment still needs appropriate HTTPS termination, production secret values, an email provider, and durable attachment storage. Cloud infrastructure is not part of this project’s local development setup. Business-hour SLA calendars are also outside the current scope; SLA targets use elapsed time.
