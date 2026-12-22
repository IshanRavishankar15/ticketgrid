# TicketGrid

**TicketGrid is a multi-tenant service desk for managing support requests from intake to resolution.** Requesters can submit and follow tickets, support teams can assign and coordinate work, and organization admins can configure workflows and priority-based response and resolution SLAs.

## Overview & Motivation

When support requests arrive through email, chat, and spreadsheets, it gets harder to tell who owns each issue, what the requester has already been told, and which work needs attention first. I wanted to build something that brings those everyday service desk tasks into one clear place.

TicketGrid gives requesters a way to submit and follow requests, support teams a shared queue for ownership and communication, and admins a way to configure workflows and response and resolution targets. Building those flows also raised the parts I found most interesting: keeping organization data separate, handling two people changing or claiming the same ticket, and tracking SLA deadlines reliably in the background.

## Screenshots

### Landing page

![TicketGrid landing page](docs/screenshots/landing_page.png)

Introduces TicketGrid and links to sign-in and workspace creation.

### How to use guide

![TicketGrid guide page](docs/screenshots/guide_page.png)

Explains the main workflows for requesters, support teams, and admins.

### Create a workspace

![TicketGrid create workspace page](docs/screenshots/create_workspace_page.png)

Lets a new organization admin register and set up a workspace.

### Workspace overview · Organization admin

![TicketGrid workspace overview](docs/screenshots/overview_page.png)

Summarizes ticket activity, workload, and SLA performance.

### Ticket list · Support agent

![TicketGrid ticket list](docs/screenshots/tickets_list.png)

Searches and filters the support queue to find work.

### Ticket board · Support agent

![TicketGrid ticket board](docs/screenshots/tickets_board.png)

Groups the current ticket results by workflow status.

### Ticket detail · Team lead

![TicketGrid ticket detail](docs/screenshots/ticket_view.png)

Shows ticket ownership, conversation, activity, and service targets.

### Create a ticket · Requester

![TicketGrid create ticket](docs/screenshots/create_ticket.png)

Lets requesters submit a support issue with its priority.

### Workflow rules · Organization admin

![TicketGrid workflow rules](docs/screenshots/workflow_page.png)

Configures allowed status transitions and the roles that can use them.

### SLA policies · Organization admin

![TicketGrid SLA policies](docs/screenshots/sla_page.png)

Sets response and resolution targets for each priority.

### People & Teams · Organization admin

![TicketGrid people and teams, members](docs/screenshots/people&teams_page1.png)

Reviews workspace members and their organization roles.

### People & Teams · Organization admin

![TicketGrid people and teams, team setup](docs/screenshots/people&teams_page2.png)

Manages support teams and team membership.
## Key Features

- **Organization workspaces:** Membership-based roles and tenant-scoped data; users can hold different roles in different organizations.
- **Ticket workflow:** Create, search, filter, sort, paginate, assign, claim, update, and archive tickets with status, priority, team, and category.
- **Collaboration:** Public replies, support-only notes, member mentions, supported file attachments, activity history, and in-app notifications.
- **Configurable rules:** Organization admins manage allowed transitions and roles for six built-in statuses.
- **SLA tracking:** Priority-based response and resolution targets, deadlines, completion / breach state, and scheduled escalation processing. Targets use elapsed time.
- **Live updates and conflict handling:** Authorized viewers receive WebSocket events; stale edits return a conflict instead of silently overwriting newer values.
- **Analytics:** Workspace ticket totals, status and priority distribution, support workload, SLA performance, and average resolution time; requester data is limited to their own tickets.

## Getting Started

### Requirements

- Docker Desktop or Docker Engine with Docker Compose v2
- Git

The Compose stack runs the frontend, API, PostgreSQL, Redis, Celery worker, and Celery Beat in containers.

### Start locally

```powershell
Copy-Item .env.example .env
docker compose up --build -d --wait
```

Open [http://localhost:3000](http://localhost:3000). The API health endpoints are [http://localhost:8000/api/health/](http://localhost:8000/api/health/) and [http://localhost:8000/api/ready/](http://localhost:8000/api/ready/). Compose applies Django migrations when the backend starts.

### Seed the demo workspace

```powershell
docker compose exec backend python manage.py seed_demo --password "Choose-a-throwaway-demo-password-123!"
```

The command is repeatable and creates four accounts, one team, a category, four tickets, and public comments. It sets the supplied password only on accounts it creates; it does not reset existing account passwords.

| Email                        | Role               |
| ---------------------------- | ------------------ |
| `admin@ticketgrid.local`     | Organization admin |
| `agent@ticketgrid.local`     | Support agent      |
| `lead@ticketgrid.local`      | Team lead          |
| `requester@ticketgrid.local` | Requester          |

Sign in with the password supplied to the seed command. Use a throwaway local password.

Useful commands:

```sh
docker compose ps
docker compose logs -f backend frontend celery-worker celery-beat
docker compose down
```

`docker compose down` retains named volumes. Add `-v` only when you want to remove local database, Redis, upload, and frontend build data.

## Usage Guide

Start at the landing page to create a workspace or sign in. The person registering a workspace becomes its organization admin. After sign-in, choose a workspace; if you belong to one organization, TicketGrid opens it directly. A user's role is attached to each organization membership, so the same person can have different access in different workspaces.

The **Overview** page gives a quick read on ticket totals, active and unassigned work, status and priority mix, workload, SLA compliance, and average resolution time. Requester analytics only include that requester's own tickets. From there, **Tickets** is the working queue: search ticket details, filter by status and priority, and sort or paginate results. Support members also have filters for unassigned tickets and their own assignments. The list and board views use the same filters and pagination, with the board showing the current result page.

Requesters use **Create ticket** to submit a title, description, and priority, then open their own requests to check status, activity, public replies, and response or resolution deadlines. They can add public comments with information the support team needs. Their organization-scoped access is limited to their own tickets, and internal support notes are not visible to them.

Support agents and team leads can open tickets to claim unassigned work or update its assignee, team, category, priority, and status. Public comments keep the requester in the conversation; internal notes give support colleagues a private place to coordinate. Support members can mention colleagues and attach PDF, TXT, PNG, or JPG files (up to 10 MB each, with up to five files per comment). The activity timeline records changes, while notifications provide a route back to affected tickets. Team leads can also review workload and SLA escalations in workspace reporting.

Organization admins use **People & Teams** to invite colleagues, assign organization roles, create teams, and manage team membership. Invitations are single-use and expire after seven days. **Workflow Rules** controls which transitions between the six built-in statuses are allowed and which support roles can make them. **SLA Policies** sets enabled response and resolution targets for Low, Normal, High, and Urgent priorities. Targets use elapsed time around the clock; policy values apply to new tickets and tickets whose priority changes, while editing a policy does not rewrite existing deadlines.

When a ticket changes after someone has opened it, the update is rejected as stale and the interface refreshes the latest ticket so the user can review and retry. This avoids silently replacing another person's work.

## Tech Stack

| Area              | Technologies                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Frontend          | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, TanStack Query, React Hook Form, Zod, Recharts |
| API and domain    | Python, Django, Django REST Framework                                                                       |
| Real time         | Django Channels, Daphne, Redis channel layer                                                                |
| Persistence       | PostgreSQL 16                                                                                               |
| Background work   | Celery, Celery Beat, Redis                                                                                  |
| Local environment | Docker Compose                                                                                              |
| Quality           | pytest, Ruff, Vitest, Testing Library, Playwright, ESLint, TypeScript                                       |

## System Architecture

TicketGrid uses a browser frontend and a Django REST API. The API is organized as a modular monolith, with `accounts`, `organizations`, and `tickets` Django apps. The frontend calls REST endpoints under `/api/`: authentication and profile routes live under `/api/auth/`, organization resources under `/api/orgs/{slug}/`, and ticket, analytics, workflow, SLA, and notification resources under the organization path. Requests use Django session authentication; state-changing requests use CSRF protection. The frontend sends the session cookie and CSRF token when communicating with the API.

For organization data, Django resolves an active membership for the requested organization and checks the member's role and ticket access in the API. Requesters are limited to their own tickets, while support and admin capabilities are checked server-side. PostgreSQL stores users, memberships, tickets, comments, activity, notifications, workflow rules, and SLA state. It is the source of truth for both REST responses and background processing.

For live ticket changes, an authenticated WebSocket connection is authorized against the organization membership and ticket. Django Channels publishes small events through Redis; connected clients then refetch the relevant REST data. This keeps REST as the canonical source while letting other viewers know that a ticket changed. Redis also backs Celery's broker and result backend. Celery Beat schedules SLA monitoring each minute, and Celery workers check due response and resolution milestones, record breaches, and create escalation notifications.

```mermaid
flowchart LR
  Browser[Next.js browser client] -->|HTTP: session + CSRF| API[Django REST Framework]
  Browser -->|Authorized WebSocket| ASGI[Daphne + Channels]
  API --> DB[(PostgreSQL)]
  API --> Redis[(Redis)]
  ASGI --> Redis
  Beat[Celery Beat] --> Worker[Celery worker]
  Worker --> DB
  Worker --> Redis
```

Memberships store organization roles, so permissions are checked in the API rather than relying on hidden interface controls. Ticket mutations write activity records with the change. Version checks reject stale edits, while PostgreSQL row locks serialize claims on unassigned tickets.

## Engineering Decisions & Challenges

- **Tenant boundaries:** People can work in more than one organization, so a single role attached to a user would be too broad. TicketGrid stores roles on organization memberships and checks the active membership in organization-scoped API requests. That lets the same person be an agent in one workspace and a requester in another, while keeping access checks alongside the data they protect.
- **Concurrent work:** A ticket can be open in several people's browsers at once. Updates include an expected version and return HTTP 409 when the ticket has changed, giving the person a chance to refresh and review before trying again. Claiming has a different race: two agents should not both take an unassigned ticket. PostgreSQL row-level locking makes that operation serialize, so one claim can win cleanly.
- **Configurable workflow:** Different support teams may want different status paths and permissions. Admins can allow or block transitions between the six built-in statuses and choose which support roles can make each allowed transition. The API checks those rules when a ticket changes, which means the settings are enforced beyond what the interface happens to display.
- **Practical realtime:** A WebSocket event does not need to duplicate the whole ticket payload. TicketGrid sends an authorized event when a ticket changes, and the client refetches the current data from REST. This keeps the event lightweight and leaves the API as the canonical place for the data and its access checks.
- **Reliable SLA processing:** Scheduled deadline checks can overlap, and database errors can interrupt a run. Celery retries transient database errors with bounded backoff; each processing pass locks the ticket and SLA rows, and a database uniqueness constraint allows only one escalation per SLA milestone. Together, these safeguards make retries safer and prevent duplicate escalation notifications.

## Deployment & Production Considerations

The existing Docker Compose setup packages the frontend, Django API, PostgreSQL, Redis, Celery worker, and scheduler as separate services, which provides a straightforward starting point for deploying those components to cloud container hosting. The repository provides local container orchestration, migrations on backend startup, health checks, and environment-based settings; it does not include a hosted deployment or cloud infrastructure configuration. A production setup would still need chosen hosting and networking, managed or persistent PostgreSQL and Redis, durable attachment storage, production secrets and allowed-origin settings, HTTPS termination with secure cookie settings, and a real email delivery provider. Local development currently uses console email and a volume for uploads.

## Testing & Reliability

Tests cover authentication and password reset, invitations, tenant isolation and role access, ticket workflow and stale-version conflicts, comments and attachment permissions, WebSocket access and delivery, SLA behavior, and repeatable demo seeding. PostgreSQL tests exercise concurrent ticket claims and SLA processing. Frontend unit tests cover authentication validation and feedback states; Playwright covers public flows and an admin workflow through ticket creation, collaboration, analytics, team and invitation management, and workflow settings. These checks target the authorization, concurrency, and end-to-end paths where regressions would affect real support work.

Run the main suites and checks in containers:

```sh
docker compose exec backend pytest -q
docker compose exec backend ruff check .
docker compose exec frontend npm run test
docker compose exec frontend npm run typecheck
docker compose --profile testing run --rm e2e
```

## What I Learned

Working through TicketGrid made me more careful about where authorization belongs: it has to follow the organization membership through the API and into each data query, not stop at what a screen shows. I also got a clearer feel for how transactions, version checks, and row locks fit together when changes happen at the same time.

I came away appreciating how much useful behavior can come from keeping rules in the right place. Workflow settings let an organization adapt its process while the backend still enforces it, and the SLA worker taught me to think about retries and partial failures as normal cases to design for. Writing tests around those paths helped me understand the guarantees the code is meant to provide.

---

<p align="center"><strong>Developed by Ishan Ravishankar</strong></p>

