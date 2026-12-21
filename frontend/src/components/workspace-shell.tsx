"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import React from "react";

import { api, ApiError } from "@/lib/api";
import type { CurrentUser, Notification } from "@/lib/types";
import { Loading } from "@/components/feedback";

export function useCurrentUser() {
  return useQuery({
    queryKey: ["current-user"],
    queryFn: () => api<{ user: CurrentUser }>("/api/auth/me/"),
    retry: (count, error) =>
      !(error instanceof ApiError && error.status === 403) && count < 1,
  });
}

export function WorkspaceGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const current = useCurrentUser();
  React.useEffect(() => {
    if (current.error instanceof ApiError && current.error.status === 403) {
      router.replace("/login");
    }
  }, [current.error, router]);
  if (current.isLoading || !current.data) return <Loading />;
  return <>{children}</>;
}

export function WorkspaceFrame({
  slug,
  children,
}: {
  slug?: string;
  children: React.ReactNode;
}) {
  const current = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const logoutMutation = useMutation({
    mutationFn: () =>
      api<void>("/api/auth/logout/", { method: "POST", body: "{}" }),
    onSuccess: () => {
      queryClient.clear();
      router.replace("/login");
    },
  });
  const user = current.data?.user;
  const selected = user?.organizations.find(
    (organization) => organization.slug === slug,
  );
  const notifications = useQuery({
    queryKey: ["notifications", slug],
    queryFn: () => api<Notification[]>(`/api/orgs/${slug}/notifications/`),
    enabled: Boolean(selected),
    refetchInterval: 30000,
  });
  const markRead = useMutation({
    mutationFn: (id: number) =>
      api<Notification>(`/api/orgs/${slug}/notifications/${id}/read/`, {
        method: "POST",
        body: "{}",
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["notifications", slug] }),
  });

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur sm:px-8">
        <div className="flex items-center gap-5">
          <Link
            className="flex items-center gap-2.5 font-semibold tracking-tight"
            href="/workspace"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              T
            </span>
            <span>ticketgrid</span>
          </Link>
          {selected && (
            <div className="hidden h-7 w-px bg-slate-200 sm:block" />
          )}
          {selected && (
            <label className="hidden items-center gap-2 text-sm font-medium sm:flex">
              <span className="sr-only">Switch organization</span>
              <select
                aria-label="Switch organization"
                className="max-w-56 cursor-pointer border-0 bg-transparent pr-8 text-sm font-medium outline-none focus:ring-0"
                value={selected.slug}
                onChange={(event) =>
                  router.push(`/workspace/${event.target.value}`)
                }
              >
                {user?.organizations.map((organization) => (
                  <option key={organization.id} value={organization.slug}>
                    {organization.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="flex items-center gap-3">
          {selected && (
            <details className="relative">
              <summary className="cursor-pointer list-none rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">
                Notifications
                {notifications.data?.some((item) => !item.read_at) ? " •" : ""}
              </summary>
              <div className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Recent activity
                </p>
                {notifications.data?.length ? (
                  notifications.data.slice(0, 8).map((item) => (
                    <Link
                      key={item.id}
                      href={`/workspace/${slug}/tickets/${item.ticket}`}
                      onClick={() => {
                        if (!item.read_at) markRead.mutate(item.id);
                      }}
                      className={`block rounded-lg px-3 py-2 text-sm hover:bg-slate-50 ${item.read_at ? "text-slate-500" : "font-medium text-slate-800"}`}
                    >
                      {item.message}
                      <span className="mt-1 block text-xs text-slate-400">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </Link>
                  ))
                ) : (
                  <p className="px-3 py-3 text-sm text-slate-500">
                    You’re all caught up.
                  </p>
                )}
              </div>
            </details>
          )}
          <span className="hidden text-sm text-slate-600 sm:block">
            {user?.display_name}
          </span>
          <button
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            disabled={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
            type="button"
          >
            {logoutMutation.isPending ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-8">
        {selected && (
          <nav
            aria-label="Mobile workspace navigation"
            className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-slate-200 bg-white/95 px-2 py-2 shadow-lg backdrop-blur md:hidden"
          >
            <Link
              aria-current={
                pathname === `/workspace/${slug}` ? "page" : undefined
              }
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${pathname === `/workspace/${slug}` ? "bg-indigo-50 text-indigo-700" : "text-slate-500"}`}
              href={`/workspace/${slug}`}
            >
              Overview
            </Link>
            <Link
              aria-current={
                pathname.startsWith(`/workspace/${slug}/tickets`)
                  ? "page"
                  : undefined
              }
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${pathname.startsWith(`/workspace/${slug}/tickets`) ? "bg-indigo-50 text-indigo-700" : "text-slate-500"}`}
              href={`/workspace/${slug}/tickets`}
            >
              Tickets
            </Link>
            <Link
              aria-current={
                pathname === `/workspace/${slug}/settings` ? "page" : undefined
              }
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${pathname === `/workspace/${slug}/settings` ? "bg-indigo-50 text-indigo-700" : "text-slate-500"}`}
              href={`/workspace/${slug}/settings`}
            >
              People
            </Link>
            {selected.role === "org_admin" && (
              <Link
                className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500"
                href={`/workspace/${slug}/sla`}
              >
                SLA
              </Link>
            )}
          </nav>
        )}
        {selected && (
          <aside className="hidden w-56 shrink-0 md:block">
            <p className="truncate px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {selected.name}
            </p>
            <nav aria-label="Workspace navigation" className="mt-4 space-y-1">
              <Link
                className={`block rounded-lg px-3 py-2.5 text-sm ${slug && pathname === `/workspace/${slug}` ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600 hover:bg-white"}`}
                href={`/workspace/${slug}`}
              >
                Overview
              </Link>
              <Link
                className={`block rounded-lg px-3 py-2.5 text-sm ${slug && pathname.startsWith(`/workspace/${slug}/tickets`) ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600 hover:bg-white"}`}
                href={`/workspace/${slug}/tickets`}
              >
                Tickets
              </Link>
              {selected.role === "org_admin" && (
                <Link
                  className={`block rounded-lg px-3 py-2.5 text-sm ${slug && pathname === `/workspace/${slug}/workflow` ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600 hover:bg-white"}`}
                  href={`/workspace/${slug}/workflow`}
                >
                  Workflow rules
                </Link>
              )}
              {selected.role === "org_admin" && (
                <Link
                  className={`block rounded-lg px-3 py-2.5 text-sm ${slug && pathname === `/workspace/${slug}/sla` ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600 hover:bg-white"}`}
                  href={`/workspace/${slug}/sla`}
                >
                  SLA policies
                </Link>
              )}
              <Link
                className="block rounded-lg px-3 py-2.5 text-sm text-slate-600 hover:bg-white"
                href={`/workspace/${slug}/settings`}
              >
                People &amp; teams
              </Link>
            </nav>
          </aside>
        )}
        <main className="min-w-0 flex-1 pb-16 md:pb-0">{children}</main>
      </div>
    </div>
  );
}
