"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { InlineError, Loading } from "@/components/feedback";
import {
  WorkspaceFrame,
  WorkspaceGate,
  useCurrentUser,
} from "@/components/workspace-shell";
import { api, errorMessage } from "@/lib/api";
import type {
  Member,
  Team,
  Ticket,
  TicketCategory,
  TicketPage,
  TicketPriority,
  TicketStatus,
} from "@/lib/types";

const statuses: TicketStatus[] = [
  "new",
  "open",
  "in_progress",
  "waiting_for_customer",
  "resolved",
  "closed",
];
const priorities: TicketPriority[] = ["low", "normal", "high", "urgent"];
const pretty = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const date = (value: string) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));

export function TicketList({ slug }: { slug: string }) {
  return (
    <WorkspaceGate>
      <TicketListContent slug={slug} />
    </WorkspaceGate>
  );
}

function TicketListContent({ slug }: { slug: string }) {
  const current = useCurrentUser();
  const organization = current.data?.user.organizations.find(
    (item) => item.slug === slug,
  );
  const router = useRouter();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const params = useMemo(
    () => new URLSearchParams({ page: String(page), ordering: "-updated_at" }),
    [page],
  );
  if (search.trim()) params.set("search", search.trim());
  if (status) params.set("status", status);
  if (priority) params.set("priority", priority);
  const tickets = useQuery({
    queryKey: ["tickets", slug, page, search, status, priority],
    queryFn: () => api<TicketPage>(`/api/orgs/${slug}/tickets/?${params}`),
    enabled: Boolean(organization),
  });
  if (current.isLoading || !organization) return <Loading />;
  return (
    <WorkspaceFrame slug={slug}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-600">
            Service desk
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Tickets
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Requests across {organization.name}.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Create ticket
        </button>
      </div>
      <div className="mt-7 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <input
          aria-label="Search tickets"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search tickets…"
          className="min-w-48 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {statuses.map((item) => (
            <option key={item} value={item}>
              {pretty(item)}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by priority"
          value={priority}
          onChange={(event) => {
            setPriority(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">All priorities</option>
          {priorities.map((item) => (
            <option key={item} value={item}>
              {pretty(item)}
            </option>
          ))}
        </select>
      </div>
      {tickets.isLoading ? (
        <Loading label="Loading tickets" />
      ) : tickets.error ? (
        <div className="mt-5">
          <InlineError>{errorMessage(tickets.error)}</InlineError>
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="hidden grid-cols-[minmax(0,1fr)_150px_120px_160px] gap-4 border-b border-slate-100 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 md:grid">
            <span>Request</span>
            <span>Status</span>
            <span>Priority</span>
            <span>Updated</span>
          </div>
          {tickets.data?.results.length ? (
            tickets.data.results.map((ticket) => (
              <Link
                key={ticket.id}
                href={`/workspace/${slug}/tickets/${ticket.id}`}
                className="grid gap-2 border-b border-slate-100 px-5 py-4 transition hover:bg-slate-50 md:grid-cols-[minmax(0,1fr)_150px_120px_160px] md:items-center md:gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-indigo-600">
                      {ticket.key}
                    </span>
                    <span className="truncate text-sm font-semibold">
                      {ticket.title}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {ticket.requester_name}
                    {ticket.category_name ? ` · ${ticket.category_name}` : ""}
                    {ticket.assignee_name
                      ? ` · ${ticket.assignee_name}`
                      : " · Unassigned"}
                  </p>
                </div>
                <span className="w-fit rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {pretty(ticket.status)}
                </span>
                <span
                  className={`text-xs font-semibold ${ticket.priority === "urgent" ? "text-rose-600" : ticket.priority === "high" ? "text-amber-600" : "text-slate-500"}`}
                >
                  {pretty(ticket.priority)}
                </span>
                <span className="text-xs text-slate-500">
                  {date(ticket.updated_at)}
                </span>
              </Link>
            ))
          ) : (
            <div className="px-6 py-14 text-center">
              <p className="font-semibold">No tickets found</p>
              <p className="mt-1 text-sm text-slate-500">
                Create a request or adjust your filters.
              </p>
              <button
                onClick={() => setShowCreate(true)}
                className="mt-4 text-sm font-semibold text-indigo-600"
              >
                Create a ticket →
              </button>
            </div>
          )}
          <div className="flex items-center justify-between px-5 py-3 text-sm text-slate-500">
            <span>{tickets.data?.count ?? 0} requests</span>
            <div className="flex gap-2">
              <button
                disabled={!tickets.data?.previous}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="rounded-md border px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={!tickets.data?.next}
                onClick={() => setPage((value) => value + 1)}
                className="rounded-md border px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
      {showCreate && (
        <CreateTicket
          slug={slug}
          onClose={() => setShowCreate(false)}
          onCreated={(ticket) => {
            setShowCreate(false);
            void client.invalidateQueries({ queryKey: ["tickets", slug] });
            router.push(`/workspace/${slug}/tickets/${ticket.id}`);
          }}
        />
      )}
    </WorkspaceFrame>
  );
}

function CreateTicket({
  slug,
  onClose,
  onCreated,
}: {
  slug: string;
  onClose: () => void;
  onCreated: (ticket: Ticket) => void;
}) {
  const categories = useQuery({
    queryKey: ["categories", slug],
    queryFn: () => api<TicketCategory[]>(`/api/orgs/${slug}/categories/`),
  });
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api<Ticket>(`/api/orgs/${slug}/tickets/`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: onCreated,
    onError: (reason) => setError(errorMessage(reason)),
  });
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl"
        onSubmit={(event) => {
          event.preventDefault();
          setError("");
          const data = new FormData(event.currentTarget);
          mutation.mutate({
            title: data.get("title"),
            description: data.get("description"),
            priority: data.get("priority"),
            category: data.get("category") || null,
          });
        }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
              New request
            </p>
            <h2 className="mt-1 text-xl font-semibold">Create a ticket</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-slate-400"
          >
            ✕
          </button>
        </div>
        {error && (
          <div className="mt-4">
            <InlineError>{error}</InlineError>
          </div>
        )}
        <label className="mt-5 block text-sm font-medium">
          Title
          <input
            name="title"
            required
            maxLength={200}
            placeholder="What do you need help with?"
            className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"
          />
        </label>
        <label className="mt-4 block text-sm font-medium">
          Description
          <textarea
            name="description"
            required
            rows={5}
            placeholder="Add the details someone needs to help…"
            className="mt-1.5 block w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 font-normal"
          />
        </label>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Priority
            <select
              name="priority"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"
            >
              {priorities.map((item) => (
                <option key={item} value={item}>
                  {pretty(item)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Category
            <select
              name="category"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 font-normal"
            >
              <option value="">No category</option>
              {categories.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            disabled={mutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {mutation.isPending ? "Creating…" : "Create ticket"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function TicketDetail({
  slug,
  ticketId,
}: {
  slug: string;
  ticketId: number;
}) {
  return (
    <WorkspaceGate>
      <TicketDetailContent slug={slug} ticketId={ticketId} />
    </WorkspaceGate>
  );
}

function TicketDetailContent({
  slug,
  ticketId,
}: {
  slug: string;
  ticketId: number;
}) {
  const user = useCurrentUser();
  const organization = user.data?.user.organizations.find(
    (item) => item.slug === slug,
  );
  const support = organization?.role !== "requester";
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState("");
  const ticketQuery = useQuery({
    queryKey: ["ticket", slug, ticketId],
    queryFn: () => api<Ticket>(`/api/orgs/${slug}/tickets/${ticketId}/`),
    enabled: Boolean(organization),
  });
  const members = useQuery({
    queryKey: ["members", slug],
    queryFn: () => api<Member[]>(`/api/orgs/${slug}/members/`),
    enabled: Boolean(support && organization),
  });
  const teams = useQuery({
    queryKey: ["teams", slug],
    queryFn: () => api<Team[]>(`/api/orgs/${slug}/teams/`),
    enabled: Boolean(support && organization),
  });
  const categories = useQuery({
    queryKey: ["categories", slug],
    queryFn: () => api<TicketCategory[]>(`/api/orgs/${slug}/categories/`),
    enabled: Boolean(support && organization),
  });
  const update = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api<Ticket>(`/api/orgs/${slug}/tickets/${ticketId}/`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    onSuccess: (ticket) => {
      client.setQueryData(["ticket", slug, ticketId], ticket);
      void client.invalidateQueries({ queryKey: ["tickets", slug] });
      setError("");
    },
    onError: (reason) => setError(errorMessage(reason)),
  });
  const archive = useMutation({
    mutationFn: () =>
      api<void>(`/api/orgs/${slug}/tickets/${ticketId}/`, { method: "DELETE" }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["tickets", slug] });
      router.push(`/workspace/${slug}/tickets`);
    },
  });
  const ticket = ticketQuery.data;
  if (ticketQuery.isLoading || user.isLoading)
    return <Loading label="Loading request" />;
  if (ticketQuery.error || !ticket || !organization)
    return (
      <WorkspaceFrame slug={slug}>
        <InlineError>
          {ticketQuery.error
            ? errorMessage(ticketQuery.error)
            : "Ticket not found."}
        </InlineError>
        <Link
          className="mt-4 inline-block text-sm font-semibold text-indigo-600"
          href={`/workspace/${slug}/tickets`}
        >
          ← Back to tickets
        </Link>
      </WorkspaceFrame>
    );
  return (
    <WorkspaceFrame slug={slug}>
      <Link
        href={`/workspace/${slug}/tickets`}
        className="text-sm font-medium text-slate-500 hover:text-indigo-600"
      >
        ← All tickets
      </Link>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-sm font-semibold text-indigo-600">
            {ticket.key}
          </p>
          <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight">
            {ticket.title}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Opened by {ticket.requester_name} · {date(ticket.created_at)}
          </p>
        </div>
        {support && (
          <button
            disabled={archive.isPending}
            onClick={() => {
              if (window.confirm("Archive this ticket?")) archive.mutate();
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600"
          >
            Archive
          </button>
        )}
      </div>
      {error && (
        <div className="mt-5">
          <InlineError>{error}</InlineError>
        </div>
      )}
      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Description
          </p>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">
            {ticket.description}
          </p>
          <div className="mt-8 border-t border-slate-100 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Activity
            </p>
            <div className="mt-4 flex gap-3">
              <span className="mt-1 size-2 rounded-full bg-indigo-500" />
              <p className="text-sm text-slate-600">
                <span className="font-medium">{ticket.requester_name}</span>{" "}
                created this request{" "}
                <span className="text-xs text-slate-400">
                  {date(ticket.created_at)}
                </span>
              </p>
            </div>
            <div className="mt-4 flex gap-3">
              <span className="mt-1 size-2 rounded-full bg-slate-300" />
              <p className="text-sm text-slate-600">
                Last updated{" "}
                <span className="text-xs text-slate-400">
                  {date(ticket.updated_at)}
                </span>
              </p>
            </div>
            <p className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              Comments and the complete audit timeline arrive in the
              collaboration phase.
            </p>
          </div>
        </section>
        <aside className="h-fit rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Properties
          </p>
          <Property label="Status">
            {support ? (
              <select
                aria-label="Status"
                value={ticket.status}
                onChange={(event) =>
                  update.mutate({ status: event.target.value })
                }
                className="w-full rounded-md border px-2.5 py-2 text-sm"
              >
                {statuses.map((item) => (
                  <option key={item} value={item}>
                    {pretty(item)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm">{pretty(ticket.status)}</span>
            )}
          </Property>
          <Property label="Priority">
            {support ? (
              <select
                aria-label="Priority"
                value={ticket.priority}
                onChange={(event) =>
                  update.mutate({ priority: event.target.value })
                }
                className="w-full rounded-md border px-2.5 py-2 text-sm"
              >
                {priorities.map((item) => (
                  <option key={item} value={item}>
                    {pretty(item)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm">{pretty(ticket.priority)}</span>
            )}
          </Property>
          <Property label="Assignee">
            {support ? (
              <select
                aria-label="Assignee"
                value={ticket.assignee ?? ""}
                onChange={(event) =>
                  update.mutate({
                    assignee: event.target.value
                      ? Number(event.target.value)
                      : null,
                  })
                }
                className="w-full rounded-md border px-2.5 py-2 text-sm"
              >
                <option value="">Unassigned</option>
                {members.data
                  ?.filter((member) => member.role !== "requester")
                  .map((member) => (
                    <option key={member.user_id} value={member.user_id}>
                      {member.display_name}
                    </option>
                  ))}
              </select>
            ) : (
              <span className="text-sm">
                {ticket.assignee_name ?? "Unassigned"}
              </span>
            )}
          </Property>
          <Property label="Team">
            {support ? (
              <select
                aria-label="Team"
                value={ticket.team ?? ""}
                onChange={(event) =>
                  update.mutate({
                    team: event.target.value
                      ? Number(event.target.value)
                      : null,
                  })
                }
                className="w-full rounded-md border px-2.5 py-2 text-sm"
              >
                <option value="">No team</option>
                {teams.data?.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm">{ticket.team_name ?? "No team"}</span>
            )}
          </Property>
          <Property label="Category">
            {support ? (
              <select
                aria-label="Category"
                value={ticket.category ?? ""}
                onChange={(event) =>
                  update.mutate({
                    category: event.target.value
                      ? Number(event.target.value)
                      : null,
                  })
                }
                className="w-full rounded-md border px-2.5 py-2 text-sm"
              >
                <option value="">No category</option>
                {categories.data?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm">
                {ticket.category_name ?? "No category"}
              </span>
            )}
          </Property>
        </aside>
      </div>
    </WorkspaceFrame>
  );
}

function Property({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-5">
      <p className="mb-1.5 text-xs text-slate-500">{label}</p>
      {children}
    </div>
  );
}
