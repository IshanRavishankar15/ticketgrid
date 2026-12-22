"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import React from "react";

import { api, ApiError } from "@/lib/api";
import type { CurrentUser, Notification } from "@/lib/types";
import { Loading } from "@/components/feedback";
import { BrandWordmark } from "@/components/brand-wordmark";

export function useCurrentUser() {
  return useQuery({
    queryKey: ["current-user"],
    queryFn: () => api<{ user: CurrentUser }>("/api/auth/me/"),
    retry: (count, error) =>
      !(error instanceof ApiError && error.status === 403) && count < 1,
  });
}

export function RedirectIfAuthenticated({
  children,
}: {
  children: React.ReactNode;
}) {
  const current = useCurrentUser();
  const router = useRouter();
  const organization = current.data?.user.organizations[0];

  React.useEffect(() => {
    if (current.data) {
      router.replace(
        organization ? `/workspace/${organization.slug}` : "/workspace",
      );
    }
  }, [current.data, organization, router]);

  return <>{children}</>;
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
  showWorkspaceNavigation = true,
}: {
  slug?: string;
  children: React.ReactNode;
  showWorkspaceNavigation?: boolean;
}) {
  const current = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const notificationsMenu = React.useRef<HTMLDetailsElement>(null);
  const profileMenu = React.useRef<HTMLDetailsElement>(null);
  const logoutMutation = useMutation({
    mutationFn: () =>
      api<void>("/api/auth/logout/", { method: "POST", body: "{}" }),
    onSuccess: () => {
      queryClient.clear();
      router.replace("/login");
    },
  });
  const user = current.data?.user;
  const displayName = user?.display_name.trim() ?? "";
  const nameParts = displayName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] ?? "Account";
  const avatarInitials =
    nameParts.length > 1
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`
      : firstName.slice(0, 1);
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
          <BrandWordmark className="text-lg" href="/workspace" />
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
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {selected && (
            <details
              className="relative"
              onToggle={(event) => {
                if (event.currentTarget.open) {
                  profileMenu.current?.removeAttribute("open");
                }
              }}
              ref={notificationsMenu}
            >
              <summary
                aria-label="Notifications"
                className="tg-button tg-button-quiet min-h-10 min-w-10 px-2"
                title="Notifications"
              >
                <svg
                  aria-hidden="true"
                  className="size-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
                  />
                </svg>
                <span className="sr-only">Notifications</span>
              </summary>
              <div className="tg-header-popover absolute right-0 z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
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
          <details
            className="relative"
            onToggle={(event) => {
              if (event.currentTarget.open) {
                notificationsMenu.current?.removeAttribute("open");
              }
            }}
            ref={profileMenu}
          >
            <summary
              aria-label={`Profile menu for ${firstName}`}
              className="tg-button tg-button-quiet min-h-10 gap-2 px-2"
              title={firstName}
            >
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800"
              >
                {avatarInitials.toUpperCase()}
              </span>
              <span className="max-w-24 truncate text-[13px] font-semibold text-slate-700">
                {firstName}
              </span>
            </summary>
            <div className="tg-header-popover absolute right-0 z-30 mt-2 w-32 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
              <button
                aria-label={
                  logoutMutation.isPending ? "Signing out" : "Sign out"
                }
                className="tg-button tg-button-quiet min-h-8 w-full justify-start px-2 text-xs"
                disabled={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
                type="button"
              >
                {logoutMutation.isPending ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </details>
        </div>
      </header>
      <div
        className={
          showWorkspaceNavigation
            ? "mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-8"
            : "mx-auto max-w-7xl"
        }
      >
        {showWorkspaceNavigation && selected && (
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
              People &amp; Teams
            </Link>
            <Link
              aria-current={pathname === "/how-to-use" ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${pathname === "/how-to-use" ? "bg-indigo-50 text-indigo-700" : "text-slate-500"}`}
              href="/how-to-use"
            >
              Help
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
        {showWorkspaceNavigation && selected && (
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
                  Workflow Rules
                </Link>
              )}
              {selected.role === "org_admin" && (
                <Link
                  className={`block rounded-lg px-3 py-2.5 text-sm ${slug && pathname === `/workspace/${slug}/sla` ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600 hover:bg-white"}`}
                  href={`/workspace/${slug}/sla`}
                >
                  SLA Policies
                </Link>
              )}
              <Link
                aria-current={
                  slug && pathname === `/workspace/${slug}/settings`
                    ? "page"
                    : undefined
                }
                className={`block rounded-lg px-3 py-2.5 text-sm ${slug && pathname === `/workspace/${slug}/settings` ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600 hover:bg-white"}`}
                href={`/workspace/${slug}/settings`}
              >
                People &amp; Teams
              </Link>
              <Link
                aria-current={pathname === "/how-to-use" ? "page" : undefined}
                className={`block rounded-lg px-3 py-2.5 text-sm ${pathname === "/how-to-use" ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600 hover:bg-white"}`}
                href="/how-to-use"
              >
                How to use TicketGrid
              </Link>
            </nav>
          </aside>
        )}
        <main
          className={
            showWorkspaceNavigation ? "min-w-0 flex-1 pb-16 md:pb-0" : "min-w-0"
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
