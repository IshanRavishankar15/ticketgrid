"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { InlineError, Loading } from "@/components/feedback";
import {
  WorkspaceFrame,
  WorkspaceGate,
  useCurrentUser,
} from "@/components/workspace-shell";
import { api, errorMessage } from "@/lib/api";
import type { SLAPolicy, TicketPriority } from "@/lib/types";

const priorities: TicketPriority[] = ["low", "normal", "high", "urgent"];
const labels: Record<TicketPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export function SLASettings({ slug }: { slug: string }) {
  return (
    <WorkspaceGate>
      <SLASettingsContent slug={slug} />
    </WorkspaceGate>
  );
}

function SLASettingsContent({ slug }: { slug: string }) {
  const user = useCurrentUser();
  const organization = user.data?.user.organizations.find(
    (item) => item.slug === slug,
  );
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["sla-policies", slug],
    queryFn: () => api<SLAPolicy[]>(`/api/orgs/${slug}/sla/`),
    enabled: Boolean(organization),
  });
  const [edited, setEdited] = useState<{
    base: SLAPolicy[] | undefined;
    value: SLAPolicy[];
  } | null>(null);
  const policies =
    edited && edited.base === query.data ? edited.value : (query.data ?? []);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api<SLAPolicy[]>(`/api/orgs/${slug}/sla/`, {
        method: "PUT",
        body: JSON.stringify({ policies }),
      }),
    onSuccess: (updated) => {
      client.setQueryData(["sla-policies", slug], updated);
      setEdited({ base: updated, value: updated });
      setError("");
      void client.invalidateQueries({ queryKey: ["sla-policies", slug] });
    },
    onError: (reason) => setError(errorMessage(reason)),
  });
  if (query.isLoading || user.isLoading)
    return <Loading label="Loading SLA policies" />;
  if (!organization || organization.role !== "org_admin") {
    return (
      <WorkspaceFrame slug={slug}>
        <InlineError>Organization admin access is required.</InlineError>
      </WorkspaceFrame>
    );
  }
  if (query.error)
    return (
      <WorkspaceFrame slug={slug}>
        <InlineError>{errorMessage(query.error)}</InlineError>
      </WorkspaceFrame>
    );

  const update = (
    priority: TicketPriority,
    field: keyof SLAPolicy,
    value: number | boolean,
  ) => {
    setEdited({
      base: query.data,
      value: policies.map((policy) =>
        policy.priority === priority ? { ...policy, [field]: value } : policy,
      ),
    });
  };
  const duration = (minutes: number) =>
    minutes >= 1440 && minutes % 1440 === 0
      ? `${minutes / 1440} days`
      : minutes >= 60 && minutes % 60 === 0
        ? `${minutes / 60} hours`
        : `${minutes} minutes`;

  return (
    <WorkspaceFrame slug={slug}>
      <div className="max-w-4xl">
        <p className="text-sm font-medium text-indigo-600">
          Workspace settings
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          SLA policies
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Set elapsed-time response and resolution targets by priority. Existing
          tickets keep their deadline snapshot; new tickets and tickets whose
          priority changes use these targets.
        </p>
        {error && (
          <div className="mt-5">
            <InlineError>{error}</InlineError>
          </div>
        )}
        <div className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="hidden grid-cols-[1fr_1fr_1fr_100px] gap-4 border-b border-slate-100 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 sm:grid">
            <span>Priority</span>
            <span>First response</span>
            <span>Resolution</span>
            <span>Enabled</span>
          </div>
          {priorities.map((priority) => {
            const policy = policies.find((item) => item.priority === priority);
            if (!policy) return null;
            return (
              <div
                key={priority}
                className="grid gap-3 border-b border-slate-100 p-5 last:border-0 sm:grid-cols-[1fr_1fr_1fr_100px] sm:items-center"
              >
                <div>
                  <p className="text-sm font-semibold">{labels[priority]}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Current targets: {duration(policy.response_minutes)} /{" "}
                    {duration(policy.resolution_minutes)}
                  </p>
                </div>
                <label className="text-xs text-slate-500">
                  Response target in minutes
                  <input
                    aria-label={`${labels[priority]} response target in minutes`}
                    type="number"
                    min={1}
                    max={43200}
                    value={policy.response_minutes}
                    onChange={(event) =>
                      update(
                        priority,
                        "response_minutes",
                        Number(event.target.value),
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  />
                </label>
                <label className="text-xs text-slate-500">
                  Resolution target in minutes
                  <input
                    aria-label={`${labels[priority]} resolution target in minutes`}
                    type="number"
                    min={1}
                    max={43200}
                    value={policy.resolution_minutes}
                    onChange={(event) =>
                      update(
                        priority,
                        "resolution_minutes",
                        Number(event.target.value),
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={policy.is_enabled}
                    onChange={(event) =>
                      update(priority, "is_enabled", event.target.checked)
                    }
                  />{" "}
                  Enabled
                </label>
              </div>
            );
          })}
        </div>
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending || policies.length !== priorities.length}
          className="mt-5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {save.isPending ? "Saving…" : "Save SLA policies"}
        </button>
      </div>
    </WorkspaceFrame>
  );
}
