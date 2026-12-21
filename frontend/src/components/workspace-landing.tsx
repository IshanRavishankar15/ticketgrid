"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { api, errorMessage } from "@/lib/api";
import type { Organization, TicketAnalytics } from "@/lib/types";
import { InlineError, Loading } from "@/components/feedback";
import {
  useCurrentUser,
  WorkspaceGate,
  WorkspaceFrame,
} from "@/components/workspace-shell";

export function WorkspaceLanding() {
  return (
    <WorkspaceGate>
      <WorkspaceLandingContent />
    </WorkspaceGate>
  );
}

function WorkspaceLandingContent() {
  const current = useCurrentUser();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const user = current.data?.user;
  const createMutation = useMutation({
    mutationFn: () =>
      api<Organization>("/api/orgs/", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    onSuccess: async (organization) => {
      await queryClient.invalidateQueries({ queryKey: ["current-user"] });
      router.push(`/workspace/${organization.slug}`);
    },
    onError: (createError) => setError(errorMessage(createError)),
  });

  useEffect(() => {
    if (user?.organizations.length === 1) {
      router.replace(`/workspace/${user.organizations[0].slug}`);
    }
  }, [router, user]);

  if (!user || user.organizations.length === 1) return <Loading />;
  return (
    <WorkspaceFrame>
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-600">
          Your account
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Choose a workspace
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Open one of your organizations or create another workspace.
        </p>
        {user.organizations.length > 0 && (
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            {user.organizations.map((organization) => (
              <Link
                key={organization.id}
                className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm"
                href={`/workspace/${organization.slug}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{organization.name}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {organization.role.replace("_", " ")}
                    </p>
                  </div>
                  <span className="text-indigo-500">↗</span>
                </div>
              </Link>
            ))}
          </div>
        )}
        <form
          className="mt-8 rounded-xl border border-slate-200 bg-white p-5"
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            createMutation.mutate();
          }}
        >
          <h2 className="font-semibold">Create an organization</h2>
          <p className="mt-1 text-sm text-slate-500">
            Each organization has its own members, teams, and tickets.
          </p>
          {error && (
            <div className="mt-4">
              <InlineError>{error}</InlineError>
            </div>
          )}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="organization-name">
              Organization name
            </label>
            <input
              id="organization-name"
              required
              minLength={2}
              maxLength={160}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Northstar Support"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
            <button
              disabled={createMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {createMutation.isPending ? "Creating…" : "Create workspace"}
            </button>
          </div>
        </form>
      </div>
    </WorkspaceFrame>
  );
}

export function OrganizationOverview({ slug }: { slug: string }) {
  return (
    <WorkspaceGate>
      <OrganizationOverviewContent slug={slug} />
    </WorkspaceGate>
  );
}

function OrganizationOverviewContent({ slug }: { slug: string }) {
  const current = useCurrentUser();
  const organization = current.data?.user.organizations.find(
    (item) => item.slug === slug,
  );
  const analytics = useQuery({
    queryKey: ["analytics", slug],
    queryFn: () => api<TicketAnalytics>(`/api/orgs/${slug}/analytics/`),
    enabled: Boolean(organization),
    refetchInterval: 60000,
  });
  const membersQuery = useQuery({
    queryKey: ["members", slug],
    queryFn: () => api<unknown[]>(`/api/orgs/${slug}/members/`),
    enabled: Boolean(organization),
  });
  const teamsQuery = useQuery({
    queryKey: ["teams", slug],
    queryFn: () => api<unknown[]>(`/api/orgs/${slug}/teams/`),
    enabled: Boolean(organization),
  });
  const router = useRouter();
  useEffect(() => {
    if (current.data && !organization) router.replace("/workspace");
  }, [current.data, organization, router]);

  if (current.isLoading || !organization) return <Loading />;
  return (
    <WorkspaceFrame slug={slug}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-600">
            Organization workspace
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            {organization.name}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Your team’s shared home for service requests.
          </p>
        </div>
        {organization.role === "org_admin" && (
          <Link
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-indigo-300"
            href={`/workspace/${slug}/settings`}
          >
            Manage organization
          </Link>
        )}
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="All requests"
          value={analytics.data?.total}
          loading={analytics.isLoading}
        />
        <Metric
          label="Active requests"
          value={analytics.data?.active}
          loading={analytics.isLoading}
        />
        <Metric
          label="Unassigned"
          value={analytics.data?.unassigned}
          loading={analytics.isLoading}
        />
        <Metric
          label="SLA compliance"
          value={
            analytics.data?.sla_compliance == null
              ? undefined
              : `${analytics.data.sla_compliance}%`
          }
          loading={analytics.isLoading}
        />
        <Metric
          label="Avg. resolution"
          value={
            analytics.data?.average_resolution_hours == null
              ? undefined
              : `${analytics.data.average_resolution_hours}h`
          }
          loading={analytics.isLoading}
        />
      </div>
      {analytics.error ? (
        <div className="mt-5">
          <InlineError>{errorMessage(analytics.error)}</InlineError>
        </div>
      ) : null}
      {analytics.data && analytics.data.total > 0 && (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold">Tickets by status</h2>
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={Object.entries(analytics.data.statuses).map(
                      ([name, value]) => ({
                        name: name.replaceAll("_", " "),
                        value,
                      }),
                    )}
                    dataKey="value"
                    nameKey="name"
                    outerRadius={88}
                    label
                  >
                    <Cell fill="#4f46e5" />
                    <Cell fill="#0ea5e9" />
                    <Cell fill="#f59e0b" />
                    <Cell fill="#8b5cf6" />
                    <Cell fill="#10b981" />
                    <Cell fill="#64748b" />
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>
          {organization.role !== "requester" && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold">Active workload</h2>
              <div className="mt-3 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.data.workload}
                    layout="vertical"
                    margin={{ left: 12, right: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis
                      dataKey="assignee__display_name"
                      type="category"
                      width={100}
                    />
                    <Tooltip />
                    <Bar dataKey="count" fill="#4f46e5" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>
      )}
      {analytics.data?.total === 0 && (
        <section className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="font-semibold">Your queue is clear</h2>
          <p className="mt-1 text-sm text-slate-500">
            New service requests will appear here.
          </p>
        </section>
      )}
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Metric
          label="Active members"
          value={membersQuery.data?.length}
          loading={membersQuery.isLoading}
        />
        <Metric
          label="Teams"
          value={teamsQuery.data?.length}
          loading={teamsQuery.isLoading}
        />
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Your role</p>
          <p className="mt-2 text-xl font-semibold capitalize">
            {organization.role.replace("_", " ")}
          </p>
        </div>
      </div>
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <p className="text-xs font-semibold uppercase tracking-[.12em] text-slate-400">
          Workspace
        </p>
        <h2 className="mt-2 text-lg font-semibold">
          Your service desk is ready for your team
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Track incoming requests, route work to a teammate, and keep every
          service request moving.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            className="inline-flex rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            href={`/workspace/${slug}/tickets`}
          >
            Open ticket queue
          </Link>
          {organization.role === "org_admin" && (
            <Link
              className="inline-flex rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-indigo-300"
              href={`/workspace/${slug}/settings`}
            >
              Invite teammates
            </Link>
          )}
        </div>
      </section>
    </WorkspaceFrame>
  );
}

function Metric({
  label,
  value,
  loading,
}: {
  label: string;
  value?: number | string;
  loading: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold">
        {loading ? "…" : (value ?? "—")}
      </p>
    </div>
  );
}
