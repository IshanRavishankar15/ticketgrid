"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { InlineError, Loading } from "@/components/feedback";
import {
  WorkspaceFrame,
  WorkspaceGate,
  useCurrentUser,
} from "@/components/workspace-shell";
import { api, errorMessage } from "@/lib/api";
import type { TicketStatus, WorkflowTransition } from "@/lib/types";

const statuses: TicketStatus[] = [
  "new",
  "open",
  "in_progress",
  "waiting_for_customer",
  "resolved",
  "closed",
];
const roles: WorkflowTransition["allowed_roles"] = [
  "agent",
  "team_lead",
  "org_admin",
];
const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function WorkflowSettings({ slug }: { slug: string }) {
  return (
    <WorkspaceGate>
      <WorkflowSettingsContent slug={slug} />
    </WorkspaceGate>
  );
}

function WorkflowSettingsContent({ slug }: { slug: string }) {
  const current = useCurrentUser();
  const organization = current.data?.user.organizations.find(
    (item) => item.slug === slug,
  );
  const rules = useQuery({
    queryKey: ["workflow", slug],
    queryFn: () => api<WorkflowTransition[]>(`/api/orgs/${slug}/workflow/`),
    enabled: Boolean(organization),
  });
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const client = useQueryClient();
  const activeSelected = useMemo(
    () =>
      selected ??
      new Set(
        (rules.data ?? []).map(
          (rule) => `${rule.from_status}:${rule.to_status}`,
        ),
      ),
    [rules.data, selected],
  );
  const mutation = useMutation({
    mutationFn: (transitions: WorkflowTransition[]) =>
      api<WorkflowTransition[]>(`/api/orgs/${slug}/workflow/`, {
        method: "PUT",
        body: JSON.stringify({ transitions }),
      }),
    onSuccess: (value) => {
      client.setQueryData(["workflow", slug], value);
      setNotice("Workflow rules saved.");
      setError("");
    },
    onError: (reason) => setError(errorMessage(reason)),
  });
  const transitions = useMemo(
    () =>
      [...activeSelected].map((key) => {
        const [from_status, to_status] = key.split(":") as [
          TicketStatus,
          TicketStatus,
        ];
        return { from_status, to_status, allowed_roles: roles };
      }),
    [activeSelected],
  );
  if (current.isLoading || !organization || rules.isLoading)
    return <Loading label="Loading workflow" />;
  if (organization.role !== "org_admin")
    return (
      <WorkspaceFrame slug={slug}>
        <InlineError>
          Organization admin access is required to configure workflow rules.
        </InlineError>
      </WorkspaceFrame>
    );
  if (rules.error)
    return (
      <WorkspaceFrame slug={slug}>
        <InlineError>{errorMessage(rules.error)}</InlineError>
      </WorkspaceFrame>
    );
  return (
    <WorkspaceFrame slug={slug}>
      <Link
        href={`/workspace/${slug}`}
        className="text-sm font-medium text-slate-500 hover:text-indigo-600"
      >
        ← Workspace
      </Link>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-600">
            Organization settings
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Workflow rules
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Choose which status changes support roles can make. Changes take
            effect immediately for new ticket updates.
          </p>
        </div>
        <button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate(transitions)}
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {mutation.isPending ? "Saving…" : "Save rules"}
        </button>
      </div>
      {error && (
        <div className="mt-5">
          <InlineError>{error}</InlineError>
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
        >
          {notice}
        </p>
      )}
      <section className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold">Allowed transitions</h2>
          <p className="mt-1 text-xs text-slate-500">
            Agents, team leads, and organization admins may use enabled
            transitions.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="bg-slate-50 p-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  From \ To
                </th>
                {statuses.map((status) => (
                  <th
                    key={status}
                    className="bg-slate-50 p-3 text-center text-xs font-semibold text-slate-500"
                  >
                    {label(status)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {statuses.map((from) => (
                <tr key={from} className="border-t border-slate-100">
                  <th className="whitespace-nowrap px-4 py-3 text-left font-semibold">
                    {label(from)}
                  </th>
                  {statuses.map((to) => {
                    const key = `${from}:${to}`;
                    const checked = activeSelected.has(key);
                    return (
                      <td key={to} className="p-2 text-center">
                        {from === to ? (
                          <span className="text-slate-300">—</span>
                        ) : (
                          <label className="inline-flex cursor-pointer items-center justify-center">
                            <span className="sr-only">
                              Allow {label(from)} to {label(to)}
                            </span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) =>
                                setSelected((current) => {
                                  const next = new Set(
                                    current ??
                                      rules.data?.map(
                                        (rule) =>
                                          `${rule.from_status}:${rule.to_status}`,
                                      ) ??
                                      [],
                                  );
                                  if (event.target.checked) next.add(key);
                                  else next.delete(key);
                                  return next;
                                })
                              }
                              className="size-4 accent-indigo-600"
                            />
                          </label>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </WorkspaceFrame>
  );
}
