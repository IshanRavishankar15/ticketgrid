"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { InlineError, Loading } from "@/components/feedback";
import {
  WorkspaceFrame,
  WorkspaceGate,
  useCurrentUser,
} from "@/components/workspace-shell";
import { api, ApiError, errorMessage } from "@/lib/api";
import type {
  Member,
  Team,
  Ticket,
  TicketActivity,
  TicketCategory,
  TicketComment,
  TicketPage,
  TicketPriority,
  TicketStatus,
  WorkflowTransition,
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
  const [assignee, setAssignee] = useState("");
  const [ordering, setOrdering] = useState("-updated_at");
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [view, setView] = useState<"list" | "board">("list");
  const params = useMemo(
    () => new URLSearchParams({ page: String(page), ordering }),
    [page, ordering],
  );
  if (search.trim()) params.set("search", search.trim());
  if (status) params.set("status", status);
  if (priority) params.set("priority", priority);
  if (assignee) params.set("assignee", assignee);
  const tickets = useQuery({
    queryKey: [
      "tickets",
      slug,
      page,
      search,
      status,
      priority,
      assignee,
      ordering,
    ],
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
          className="tg-button tg-button-primary"
        >
          Create ticket
        </button>
      </div>
      <div className="mt-7 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <div
          className="mr-auto flex rounded-lg bg-slate-100 p-1"
          aria-label="Ticket view"
        >
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${view === "list" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"}`}
          >
            List
          </button>
          <button
            type="button"
            aria-pressed={view === "board"}
            onClick={() => setView("board")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${view === "board" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"}`}
          >
            Board
          </button>
        </div>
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
        {organization.role !== "requester" && (
          <select
            aria-label="Filter by assignment"
            value={assignee}
            onChange={(event) => {
              setAssignee(event.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">All assignments</option>
            <option value="unassigned">Unassigned</option>
            <option value="me">Assigned to me</option>
          </select>
        )}
        <select
          aria-label="Sort tickets"
          value={ordering}
          onChange={(event) => {
            setOrdering(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="-updated_at">Recently updated</option>
          <option value="updated_at">Least recently updated</option>
          <option value="-created_at">Newest created</option>
          <option value="created_at">Oldest created</option>
          <option value="title">Title A–Z</option>
          <option value="-title">Title Z–A</option>
          <option value="priority">Priority</option>
          <option value="status">Status</option>
        </select>
      </div>
      {tickets.isLoading ? (
        <Loading label="Loading tickets" />
      ) : tickets.error ? (
        <div className="mt-5">
          <InlineError>{errorMessage(tickets.error)}</InlineError>
        </div>
      ) : view === "board" ? (
        <div className="mt-4 grid gap-3 overflow-x-auto pb-2 sm:grid-cols-2 xl:grid-cols-3">
          {statuses.map((column) => {
            const columnTickets =
              tickets.data?.results.filter((item) => item.status === column) ??
              [];
            return (
              <section
                key={column}
                aria-label={`${pretty(column)} tickets`}
                className="min-h-56 rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{pretty(column)}</h2>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs text-slate-500">
                    {columnTickets.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {columnTickets.map((ticket) => (
                    <Link
                      key={ticket.id}
                      href={`/workspace/${slug}/tickets/${ticket.id}`}
                      className="block rounded-lg border border-slate-200 bg-white p-3 hover:border-indigo-300"
                    >
                      <span className="font-mono text-[10px] font-semibold text-indigo-600">
                        {ticket.key}
                      </span>
                      <p className="mt-1 text-sm font-semibold">
                        {ticket.title}
                      </p>
                      <p className="mt-2 text-xs text-slate-500">
                        {ticket.assignee_name ?? "Unassigned"} ·{" "}
                        {pretty(ticket.priority)}
                      </p>
                    </Link>
                  ))}
                  {columnTickets.length === 0 && (
                    <p className="rounded-lg border border-dashed border-slate-200 bg-white/60 px-3 py-5 text-center text-xs text-slate-400">
                      No tickets
                    </p>
                  )}
                </div>
              </section>
            );
          })}
          <p className="text-xs text-slate-400 sm:col-span-2 xl:col-span-3">
            Board displays the current filtered page (
            {tickets.data?.results.length ?? 0} of {tickets.data?.count ?? 0}).
            Use Next to view more tickets.
          </p>
          <div className="flex gap-2">
            <button
              disabled={!tickets.data?.previous}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="tg-button tg-button-secondary min-h-9 px-3 py-1.5 text-sm"
            >
              Previous
            </button>
            <button
              disabled={!tickets.data?.next}
              onClick={() => setPage((value) => value + 1)}
              className="tg-button tg-button-secondary min-h-9 px-3 py-1.5 text-sm"
            >
              Next
            </button>
          </div>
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
                className="tg-button tg-button-quiet mt-3 min-h-9 px-3 text-sm"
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
                className="tg-button tg-button-secondary min-h-9 px-3 py-1.5"
              >
                Previous
              </button>
              <button
                disabled={!tickets.data?.next}
                onClick={() => setPage((value) => value + 1)}
                className="tg-button tg-button-secondary min-h-9 px-3 py-1.5"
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
            className="tg-button tg-button-quiet min-h-9 px-2 text-slate-500"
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
            className="tg-button tg-button-secondary"
          >
            Cancel
          </button>
          <button
            disabled={mutation.isPending}
            className="tg-button tg-button-primary"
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
  const [commentBody, setCommentBody] = useState("");
  const [internalNote, setInternalNote] = useState(false);
  const [mentionIds, setMentionIds] = useState<number[]>([]);
  const [attachments, setAttachments] = useState<FileList | null>(null);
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
  const workflow = useQuery({
    queryKey: ["workflow", slug],
    queryFn: () => api<WorkflowTransition[]>(`/api/orgs/${slug}/workflow/`),
    enabled: Boolean(support && organization),
  });
  const activity = useQuery({
    queryKey: ["ticket-activity", slug, ticketId],
    queryFn: () =>
      api<TicketActivity[]>(`/api/orgs/${slug}/tickets/${ticketId}/activity/`),
    enabled: Boolean(organization),
  });
  const comments = useQuery({
    queryKey: ["ticket-comments", slug, ticketId],
    queryFn: () =>
      api<TicketComment[]>(`/api/orgs/${slug}/tickets/${ticketId}/comments/`),
    enabled: Boolean(organization),
  });
  useEffect(() => {
    if (!organization) return;
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
    const url = new URL(`/ws/orgs/${slug}/tickets/${ticketId}/`, base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      socket = new WebSocket(url);
      socket.onmessage = () => {
        void client.invalidateQueries({ queryKey: ["ticket", slug, ticketId] });
        void client.invalidateQueries({
          queryKey: ["ticket-comments", slug, ticketId],
        });
        void client.invalidateQueries({
          queryKey: ["ticket-activity", slug, ticketId],
        });
        void client.invalidateQueries({ queryKey: ["tickets", slug] });
        void client.invalidateQueries({ queryKey: ["notifications", slug] });
      };
      socket.onclose = (event) => {
        if (!stopped && event.code !== 4401 && event.code !== 4403)
          retry = setTimeout(connect, 2000);
      };
    };
    connect();
    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      socket?.close();
    };
  }, [client, organization, slug, ticketId]);
  const addComment = useMutation({
    mutationFn: () => {
      const body = new FormData();
      body.set("body", commentBody);
      body.set("is_internal", String(internalNote));
      body.set("mentioned_user_ids", JSON.stringify(mentionIds));
      for (const file of Array.from(attachments ?? []))
        body.append("attachments", file);
      return api<TicketComment>(
        `/api/orgs/${slug}/tickets/${ticketId}/comments/`,
        { method: "POST", body },
      );
    },
    onSuccess: () => {
      setCommentBody("");
      setMentionIds([]);
      setAttachments(null);
      setInternalNote(false);
      void client.invalidateQueries({
        queryKey: ["ticket-comments", slug, ticketId],
      });
      void client.invalidateQueries({
        queryKey: ["ticket-activity", slug, ticketId],
      });
    },
    onError: (reason) => setError(errorMessage(reason)),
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
      void client.invalidateQueries({
        queryKey: ["ticket-activity", slug, ticketId],
      });
      setError("");
    },
    onError: (reason) => {
      setError(errorMessage(reason));
      if (reason instanceof ApiError && reason.status === 409) {
        void client.invalidateQueries({ queryKey: ["ticket", slug, ticketId] });
      }
    },
  });
  const archive = useMutation({
    mutationFn: () =>
      api<void>(`/api/orgs/${slug}/tickets/${ticketId}/`, {
        method: "DELETE",
        body: JSON.stringify({ expected_version: ticketQuery.data?.version }),
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["tickets", slug] });
      router.push(`/workspace/${slug}/tickets`);
    },
    onError: (reason) => {
      setError(errorMessage(reason));
      if (reason instanceof ApiError && reason.status === 409) {
        void client.invalidateQueries({ queryKey: ["ticket", slug, ticketId] });
      }
    },
  });
  const claim = useMutation({
    mutationFn: () =>
      api<Ticket>(`/api/orgs/${slug}/tickets/${ticketId}/claim/`, {
        method: "POST",
        body: "{}",
      }),
    onSuccess: (updated) => {
      client.setQueryData(["ticket", slug, ticketId], updated);
      void client.invalidateQueries({
        queryKey: ["ticket-activity", slug, ticketId],
      });
      void client.invalidateQueries({ queryKey: ["tickets", slug] });
      setError("");
    },
    onError: (reason) => {
      setError(errorMessage(reason));
      void client.invalidateQueries({ queryKey: ["ticket", slug, ticketId] });
    },
  });
  const ticket = ticketQuery.data;
  const availableStatuses = ticket
    ? statuses.filter(
        (candidate) =>
          candidate === ticket.status ||
          workflow.data?.some(
            (rule) =>
              rule.from_status === ticket.status &&
              rule.to_status === candidate &&
              organization?.role &&
              rule.allowed_roles.includes(
                organization.role as Exclude<
                  typeof organization.role,
                  "requester"
                >,
              ),
          ),
      )
    : [];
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
        {support && ticket.assignee === null && (
          <button
            disabled={claim.isPending}
            onClick={() => claim.mutate()}
            className="tg-button tg-button-primary min-h-9 px-3"
          >
            {claim.isPending ? "Claiming…" : "Claim ticket"}
          </button>
        )}
        {support && (
          <button
            disabled={archive.isPending}
            onClick={() => {
              if (window.confirm("Archive this ticket?")) archive.mutate();
            }}
            className="tg-button tg-button-secondary min-h-9 px-3"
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
      <section className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        {ticket.sla ? (
          <>
            <SLADeadline
              label="First response"
              dueAt={ticket.sla.response_due_at}
              completedAt={ticket.sla.first_response_at}
              breachedAt={ticket.sla.response_breached_at}
            />
            <SLADeadline
              label="Resolution"
              dueAt={ticket.sla.resolution_due_at}
              completedAt={ticket.sla.resolution_completed_at}
              breachedAt={ticket.sla.resolution_breached_at}
            />
          </>
        ) : (
          <p className="text-sm text-slate-500">
            No SLA policy applies to this ticket.
          </p>
        )}
      </section>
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
            <p className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              {activity.isLoading
                ? "Loading activity…"
                : activity.error
                  ? "Activity could not be loaded."
                  : "Ticket changes are recorded in this workspace audit history."}
            </p>
            <div className="mt-4 space-y-3">
              {activity.data?.map((item) => (
                <div key={item.id} className="flex gap-3">
                  <span className="mt-1 size-2 rounded-full bg-indigo-400" />
                  <p className="text-sm text-slate-600">
                    <span className="font-medium">
                      {item.actor_name ?? "A workspace member"}
                    </span>{" "}
                    {activityLabel(item.action, item.changes)}{" "}
                    <span className="text-xs text-slate-400">
                      {date(item.created_at)}
                    </span>
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-7 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Conversation
                </p>
                <span className="text-xs text-slate-400">Updates live</span>
              </div>
              {comments.isLoading ? (
                <p className="mt-4 text-sm text-slate-500">
                  Loading conversation…
                </p>
              ) : comments.error ? (
                <p className="mt-4 text-sm text-rose-600">
                  Conversation could not be loaded.
                </p>
              ) : comments.data?.length ? (
                <div className="mt-4 space-y-3">
                  {comments.data.map((item) => (
                    <article
                      key={item.id}
                      className={`rounded-xl p-4 ${item.is_internal ? "border border-amber-200 bg-amber-50" : "bg-slate-50"}`}
                    >
                      <div className="flex justify-between gap-3">
                        <p className="text-sm font-semibold">
                          {item.author_name}
                          {item.is_internal && (
                            <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              Internal note
                            </span>
                          )}
                        </p>
                        <time className="text-xs text-slate-400">
                          {date(item.created_at)}
                        </time>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                        {item.body}
                      </p>
                      {item.attachments.map((file) => (
                        <a
                          key={file.id}
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-block rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700"
                        >
                          {file.original_name} · {(file.size / 1024).toFixed(0)}{" "}
                          KB
                        </a>
                      ))}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  No messages yet. Add a comment to start the conversation.
                </p>
              )}
              <form
                className="mt-5 rounded-xl border border-slate-200 p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  addComment.mutate();
                }}
              >
                <label className="sr-only" htmlFor="ticket-comment">
                  Write a comment
                </label>
                <textarea
                  id="ticket-comment"
                  required
                  maxLength={10000}
                  value={commentBody}
                  onChange={(event) => setCommentBody(event.target.value)}
                  placeholder={
                    internalNote
                      ? "Add an internal note for your support team…"
                      : "Write a reply…"
                  }
                  rows={4}
                  className="w-full resize-y rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
                {support && (
                  <label className="mt-3 flex items-center gap-2 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={internalNote}
                      onChange={(event) =>
                        setInternalNote(event.target.checked)
                      }
                    />{" "}
                    Internal note (visible to support members)
                  </label>
                )}
                {support && members.data?.length ? (
                  <label className="mt-3 block text-xs text-slate-500">
                    Mention members
                    <select
                      aria-label="Mention members"
                      multiple
                      value={mentionIds.map(String)}
                      onChange={(event) =>
                        setMentionIds(
                          Array.from(event.target.selectedOptions, (option) =>
                            Number(option.value),
                          ),
                        )
                      }
                      className="mt-1 block min-h-16 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                    >
                      {members.data
                        .filter((member) => member.role !== "requester")
                        .map((member) => (
                          <option key={member.user_id} value={member.user_id}>
                            {member.display_name} · {member.email}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <label className="text-xs text-slate-500">
                    Attach files (PDF, TXT, PNG, JPG; up to 10 MB each)
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.txt,.png,.jpg,.jpeg,application/pdf,text/plain,image/png,image/jpeg"
                      onChange={(event) => setAttachments(event.target.files)}
                      className="mt-1 block max-w-64 text-xs"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={addComment.isPending || !commentBody.trim()}
                    className="tg-button tg-button-primary"
                  >
                    {addComment.isPending
                      ? "Posting…"
                      : internalNote
                        ? "Add internal note"
                        : "Send comment"}
                  </button>
                </div>
              </form>
            </div>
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
                disabled={update.isPending}
                onChange={(event) =>
                  update.mutate({
                    expected_version: ticket.version,
                    status: event.target.value,
                  })
                }
                className="w-full rounded-md border px-2.5 py-2 text-sm"
              >
                {availableStatuses.map((item) => (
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
                disabled={update.isPending}
                onChange={(event) =>
                  update.mutate({
                    expected_version: ticket.version,
                    priority: event.target.value,
                  })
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
                disabled={update.isPending}
                onChange={(event) =>
                  update.mutate({
                    expected_version: ticket.version,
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
                disabled={update.isPending}
                onChange={(event) =>
                  update.mutate({
                    expected_version: ticket.version,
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
                disabled={update.isPending}
                onChange={(event) =>
                  update.mutate({
                    expected_version: ticket.version,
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

function SLADeadline({
  label,
  dueAt,
  completedAt,
  breachedAt,
}: {
  label: string;
  dueAt: string | null;
  completedAt: string | null;
  breachedAt: string | null;
}) {
  return (
    <div className="rounded-lg bg-slate-50 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <span
          className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${breachedAt ? "bg-rose-100 text-rose-700" : completedAt ? "bg-emerald-100 text-emerald-700" : "bg-indigo-50 text-indigo-700"}`}
        >
          {breachedAt ? "Breached" : completedAt ? "Met" : "Open"}
        </span>
      </div>
      <p className="mt-2 text-sm font-medium text-slate-800">
        {completedAt
          ? `Completed ${date(completedAt)}`
          : dueAt
            ? `Due ${date(dueAt)}`
            : "Disabled for this priority"}
      </p>
    </div>
  );
}

function activityLabel(action: string, changes: TicketActivity["changes"]) {
  if (action === "created") return "created this request.";
  if (action === "claimed") return "claimed this request.";
  if (action === "archived") return "archived this request.";
  const status = changes.status;
  if (status) {
    return `changed status from ${pretty(String(status.from ?? "new"))} to ${pretty(String(status.to ?? "unknown"))}.`;
  }
  const fields = Object.keys(changes).join(", ");
  return fields ? `updated ${fields}.` : "updated this request.";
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
