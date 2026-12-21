# TicketGrid

TicketGrid is a collaborative service desk and workflow management platform. The implementation has completed Phase 7; Phase 8 verification is in progress, with the Playwright browser run deferred due to the current host and container runtime limitations.

## Requirements

- Docker Desktop (or Docker Engine) with Docker Compose v2
- Git

Python, Node.js, PostgreSQL, Redis, and Celery run in containers; they do not need to be installed on the host.

## Start locally

1. Copy `.env.example` to `.env` and adjust values if needed (`Copy-Item .env.example .env` in PowerShell, or `cp .env.example .env` in macOS/Linux shells).
2. Start the complete development stack:

   ```sh
   docker compose up --build
   ```

3. Open the frontend at <http://localhost:3000>. The API is at <http://localhost:8000/api/health/> and its database/Redis readiness endpoint is <http://localhost:8000/api/ready/>.
4. Stop the services with `docker compose down`. PostgreSQL and Redis data remain in named volumes. To remove local data intentionally, use `docker compose down -v`.

The frontend and backend source directories are bind-mounted for hot reload. Django runs migrations on backend startup. Celery Beat schedules SLA deadline monitoring every minute; the worker retries transient database failures with bounded backoff.

## Accounts and organizations

Registration creates an organization and grants its creator the organization-admin role. Django session cookies and CSRF protection secure browser requests. Local password-reset and invitation emails use Django’s console email backend, so links are visible in `docker compose logs -f backend`. Invitations are single-use and expire after seven days. Organization, member, team, and invitation endpoints are scoped to the authenticated user's active membership.

The authentication API includes `/api/auth/csrf/`, `/api/auth/register/`, `/api/auth/login/`, `/api/auth/logout/`, `/api/auth/me/`, `/api/auth/profile/`, and password-reset request/confirm endpoints. Organization APIs are under `/api/orgs/`.

## Tickets

Open a workspace and select **Tickets** to create and manage service requests. Ticket lists support text search, status and priority filters, sorting, pagination, and unassigned/me assignment filters through the API. Requesters can see only their own organization's tickets; support agents, team leads, and organization admins can manage tickets, assign support members and teams, update status/priority/category, and archive requests. Categories are organization-scoped and can be created by support members through the API. Ticket IDs display as `TG-000001` and status changes are validated against the built-in workflow.

Ticket endpoints are under `/api/orgs/{slug}/tickets/` and categories under `/api/orgs/{slug}/categories/`. List requests return a paginated response with `count`, `next`, `previous`, and `results`.

Ticket edits require the current `version` as `expected_version`. A stale update returns HTTP 409 with the current version. Claim requests use a PostgreSQL row lock so only one agent can claim an unassigned ticket. Each successful create, edit, claim, and archive writes a ticket activity record in the same transaction. Organization admins can replace allowed status transitions at `/api/orgs/{slug}/workflow/`; the workspace editor is available under **Workflow rules**. The backend test suite includes concurrent claim requests using separate connections against PostgreSQL.

## Collaboration and real-time updates

Ticket conversations support public comments and support-only internal notes. Requesters can read and write public comments on their own tickets; active support members can add internal notes. Comments can mention active workspace members and carry up to five PDF, text, PNG, or JPEG attachments (10 MB each). Attachments are stored under the persistent `ticketgrid_media` Docker volume and downloaded through an authenticated endpoint, with internal notes and other organizations excluded from requester access. In-app notifications are scoped to the recipient and organization and can be marked read.

`GET` and `POST /api/orgs/{slug}/tickets/{id}/comments/` list or add comments. `GET /api/orgs/{slug}/notifications/` lists the current member's recent notifications, while `POST /api/orgs/{slug}/notifications/{id}/read/` marks one as read. Ticket WebSockets use `/ws/orgs/{slug}/tickets/{id}/`; the server checks the Django session, active organization membership, and requester ownership before accepting. Events contain only an event type so clients refetch authorized REST data. Events publish after commit; PostgreSQL remains the source of truth. The frontend reconnects and invalidates ticket, conversation, activity, and notification queries on events.

## SLA and background processing

The ticket screen shows the first-response and resolution deadlines and whether each milestone was met or breached. Organization admins can configure elapsed-time targets by priority under **SLA policies**. Defaults range from 8 hours to 1 hour for response and 3 days to 8 hours for resolution, from low to urgent. Policy changes apply to new tickets and tickets whose priority changes; existing deadlines remain snapshotted. A support member's first public comment records first response, and resolving or closing a ticket records completion.

The workspace overview reports tenant-scoped request totals, status distribution, support workload, SLA compliance, and average resolution time. Requester analytics only include their own requests. The ticket queue offers list and Kanban board views with shared filters and pagination; on the board, each status column represents the current page of results.

SLA policies are read and updated at `/api/orgs/{slug}/sla/`; updates require organization-admin access and include one policy per priority. Ticket responses include the SLA state. `tickets.tasks.monitor_sla_deadlines` processes deadlines every minute. Each scan locks ticket and SLA rows in a consistent order, writes breach and escalation records in one transaction, and notifies the assigned agent plus active team leads and organization admins. A unique database constraint prevents duplicate escalations when runs overlap or retry. Deadlines use elapsed UTC time (24/7).

## Automated validation

Run backend checks in the Compose container with `docker compose exec backend pytest -q`, and frontend checks with `docker compose exec frontend npm run test`, `npm run lint`, `npm run typecheck`, and `npm run build`. Browser tests in `frontend/e2e` run with `docker compose --profile testing run --rm e2e`. The E2E runner uses the Playwright version-pinned Ubuntu image because Playwright browser builds do not support Alpine/musl. CI uses this same runner. The backend test suite uses PostgreSQL for real concurrent ticket claim and SLA escalation coverage.

## Architecture

The system uses a modular Django monolith with a Next.js App Router frontend. The browser calls Django REST Framework directly using session cookies and CSRF protection. Django serves HTTP and authorized Channels WebSockets through Daphne/ASGI. PostgreSQL is the source of truth; Redis backs Channels and Celery. Compose services share a private network and use health checks to gate startup.

```mermaid
flowchart LR
  Browser -->|REST + session / CSRF| Next[Next.js]
  Browser -->|WebSocket| ASGI[Django ASGI + Channels]
  Next --> API[Django REST API]
  API --> DB[(PostgreSQL)]
  API --> Redis[(Redis)]
  ASGI --> Redis
  Worker[Celery worker] --> DB
  Worker --> Redis
  Beat[Celery Beat] --> Worker
```

## Useful commands

```sh
docker compose ps
docker compose logs -f backend frontend
docker compose exec backend python manage.py check
docker compose exec backend ruff check .
docker compose exec backend pytest -q
docker compose exec frontend npm run lint
docker compose exec frontend npm run typecheck
docker compose exec frontend npm run format:check
```

The initial GitHub Actions workflow builds the container images, starts PostgreSQL and Redis, and runs Django checks, pytest, Ruff, frontend linting, formatting, and type checks. Ticket API, workflow authorization, stale updates, concurrent claim, collaboration permissions, attachment handling, WebSocket authorization/event delivery, SLA policy authorization, and concurrent idempotent escalation coverage is included in the backend suite.

## Configuration

`.env.example` documents local configuration. Do not commit `.env` or production secrets. Set a strong `DJANGO_SECRET_KEY`, disable debug mode, and configure trusted hosts/origins and secure-cookie settings in deployment environments. No cloud-specific infrastructure is required.
