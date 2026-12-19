# TicketGrid

TicketGrid is a collaborative service desk and workflow management platform. This repository is being built in explicit phases; the current implementation is **Phase 2: Authentication, Organizations and RBAC**.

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

The frontend and backend source directories are bind-mounted for hot reload. Django runs migrations on backend startup. Celery worker and Beat services are present for later phases; no business tasks are scheduled yet.

## Accounts and organizations

Registration creates an organization and grants its creator the organization-admin role. Django session cookies and CSRF protection secure browser requests. Local password-reset and invitation emails use Django’s console email backend, so links are visible in `docker compose logs -f backend`. Invitations are single-use and expire after seven days. Organization, member, team, and invitation endpoints are scoped to the authenticated user's active membership.

The authentication API includes `/api/auth/csrf/`, `/api/auth/register/`, `/api/auth/login/`, `/api/auth/logout/`, `/api/auth/me/`, `/api/auth/profile/`, and password-reset request/confirm endpoints. Organization APIs are under `/api/orgs/`.

## Architecture

The system uses a modular Django monolith with a Next.js App Router frontend. The browser calls Django REST Framework directly using session cookies and CSRF protection. Django serves HTTP through Daphne/ASGI and is prepared for Channels WebSockets. PostgreSQL is the source of truth; Redis backs Channels and Celery. Compose services share a private network and use health checks to gate startup.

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

The initial GitHub Actions workflow builds the container images, starts PostgreSQL and Redis, and runs Django checks plus frontend linting. Application tests will be introduced in later phases.

## Configuration

`.env.example` documents local configuration. Do not commit `.env` or production secrets. Set a strong `DJANGO_SECRET_KEY`, disable debug mode, and configure trusted hosts/origins and secure-cookie settings in deployment environments. No cloud-specific infrastructure is required.
