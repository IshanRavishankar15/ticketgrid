"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { api, ApiError, errorMessage } from "@/lib/api";
import type {
  Invitation,
  Member,
  Organization,
  Role,
  Team,
  TeamMember,
} from "@/lib/types";
import { InlineError, Loading } from "@/components/feedback";
import {
  useCurrentUser,
  WorkspaceFrame,
  WorkspaceGate,
} from "@/components/workspace-shell";

const roleOptions: { value: Role; label: string }[] = [
  { value: "requester", label: "Requester" },
  { value: "agent", label: "Support agent" },
  { value: "team_lead", label: "Team lead" },
  { value: "org_admin", label: "Organization admin" },
];
const emptyTeams: Team[] = [];

export function OrganizationSettings({ slug }: { slug: string }) {
  return (
    <WorkspaceGate>
      <OrganizationSettingsContent slug={slug} />
    </WorkspaceGate>
  );
}

function OrganizationSettingsContent({ slug }: { slug: string }) {
  const router = useRouter();
  const current = useCurrentUser();
  const user = current.data?.user;
  const membership = user?.organizations.find((item) => item.slug === slug);
  const isAdmin = membership?.role === "org_admin";
  const queryClient = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("agent");
  const [teamName, setTeamName] = useState("");
  const [teamDescription, setTeamDescription] = useState("");
  const [teamUserIds, setTeamUserIds] = useState<Record<number, string>>({});
  const [organizationName, setOrganizationName] = useState<string>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const organizationQuery = useQuery({
    queryKey: ["organization", slug],
    queryFn: () => api<Organization>(`/api/orgs/${slug}/`),
    enabled: Boolean(membership),
  });
  const membersQuery = useQuery({
    queryKey: ["members", slug],
    queryFn: () => api<Member[]>(`/api/orgs/${slug}/members/`),
    enabled: Boolean(membership),
  });
  const teamsQuery = useQuery({
    queryKey: ["teams", slug],
    queryFn: () => api<Team[]>(`/api/orgs/${slug}/teams/`),
    enabled: Boolean(membership),
  });
  const invitationsQuery = useQuery({
    queryKey: ["invitations", slug],
    queryFn: () => api<Invitation[]>(`/api/orgs/${slug}/invitations/`),
    enabled: isAdmin,
  });
  const teams = teamsQuery.data ?? emptyTeams;
  const teamMemberQueries = useQueries({
    queries: teams.map((team) => ({
      queryKey: ["team-members", slug, team.id],
      queryFn: () =>
        api<TeamMember[]>(`/api/orgs/${slug}/teams/${team.id}/members/`),
      enabled: Boolean(membership),
    })),
  });
  const teamMembers = useMemo(
    () =>
      Object.fromEntries(
        teams.map((team, index) => [
          team.id,
          teamMemberQueries[index]?.data ?? [],
        ]),
      ),
    [teamMemberQueries, teams],
  );

  useEffect(() => {
    if (current.data && !membership) router.replace("/workspace");
  }, [current.data, membership, router]);

  function clearFeedback() {
    setError("");
    setNotice("");
  }

  async function refreshOrganization() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["current-user"] }),
      queryClient.invalidateQueries({ queryKey: ["organization", slug] }),
      queryClient.invalidateQueries({ queryKey: ["members", slug] }),
      queryClient.invalidateQueries({ queryKey: ["teams", slug] }),
      queryClient.invalidateQueries({ queryKey: ["invitations", slug] }),
      queryClient.invalidateQueries({ queryKey: ["team-members", slug] }),
    ]);
  }

  function mutationOptions(successMessage: string) {
    return {
      onSuccess: async () => {
        clearFeedback();
        setNotice(successMessage);
        await refreshOrganization();
      },
      onError: (mutationError: unknown) => {
        setNotice("");
        setError(errorMessage(mutationError));
      },
    };
  }

  const organizationMutation = useMutation({
    mutationFn: () =>
      api<Organization>(`/api/orgs/${slug}/`, {
        method: "PATCH",
        body: JSON.stringify({
          name: organizationName ?? organizationQuery.data?.name ?? "",
        }),
      }),
    ...mutationOptions("Organization settings saved."),
  });
  const inviteMutation = useMutation({
    mutationFn: () =>
      api<Invitation>(`/api/orgs/${slug}/invitations/`, {
        method: "POST",
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      }),
    ...mutationOptions("Invitation sent."),
    onSuccess: async () => {
      setInviteEmail("");
      clearFeedback();
      setNotice(
        "Invitation sent. In local development, the invitation link is printed in the backend logs.",
      );
      await refreshOrganization();
    },
  });
  const roleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: number; role: Role }) =>
      api<Member>(`/api/orgs/${slug}/members/${memberId}/`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    ...mutationOptions("Member role updated."),
  });
  const removeMemberMutation = useMutation({
    mutationFn: (memberId: number) =>
      api<void>(`/api/orgs/${slug}/members/${memberId}/`, { method: "DELETE" }),
    ...mutationOptions("Member removed from the organization."),
  });
  const teamMutation = useMutation({
    mutationFn: () =>
      api<Team>(`/api/orgs/${slug}/teams/`, {
        method: "POST",
        body: JSON.stringify({ name: teamName, description: teamDescription }),
      }),
    ...mutationOptions("Team created."),
    onSuccess: async () => {
      setTeamName("");
      setTeamDescription("");
      clearFeedback();
      setNotice("Team created.");
      await refreshOrganization();
    },
  });
  const removeTeamMutation = useMutation({
    mutationFn: (teamId: number) =>
      api<void>(`/api/orgs/${slug}/teams/${teamId}/`, { method: "DELETE" }),
    ...mutationOptions("Team deleted."),
  });
  const addTeamMemberMutation = useMutation({
    mutationFn: ({ teamId, userId }: { teamId: number; userId: number }) =>
      api<TeamMember>(`/api/orgs/${slug}/teams/${teamId}/members/`, {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }),
    ...mutationOptions("Team member added."),
  });
  const removeTeamMemberMutation = useMutation({
    mutationFn: ({ teamId, userId }: { teamId: number; userId: number }) =>
      api<void>(`/api/orgs/${slug}/teams/${teamId}/members/${userId}/`, {
        method: "DELETE",
      }),
    ...mutationOptions("Team member removed."),
  });
  const revokeInvitationMutation = useMutation({
    mutationFn: (invitationId: number) =>
      api<void>(`/api/orgs/${slug}/invitations/${invitationId}/`, {
        method: "DELETE",
      }),
    ...mutationOptions("Invitation revoked."),
  });

  if (current.isLoading || organizationQuery.isLoading || !membership)
    return <Loading />;
  if (
    organizationQuery.error instanceof ApiError &&
    organizationQuery.error.status === 404
  ) {
    return (
      <WorkspaceFrame slug={slug}>
        <InlineError>Organization not found.</InlineError>
      </WorkspaceFrame>
    );
  }

  const members = membersQuery.data ?? [];
  return (
    <WorkspaceFrame slug={slug}>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-600">
            Organization settings
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            People &amp; teams
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage access to {organizationQuery.data?.name ?? slug}.
          </p>
        </div>
        <Link
          className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
          href={`/workspace/${slug}`}
        >
          ← Back to overview
        </Link>
      </div>
      {error && (
        <div className="mb-4">
          <InlineError>{error}</InlineError>
        </div>
      )}
      {notice && (
        <p
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          {notice}
        </p>
      )}

      {isAdmin && (
        <section className="mb-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="font-semibold">Organization profile</h2>
          <p className="mt-1 text-sm text-slate-500">
            Update the name shown to your members.
          </p>
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              clearFeedback();
              organizationMutation.mutate();
            }}
          >
            <label className="sr-only" htmlFor="org-name">
              Organization name
            </label>
            <input
              id="org-name"
              required
              maxLength={160}
              value={organizationName ?? organizationQuery.data?.name ?? ""}
              onChange={(event) => setOrganizationName(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
            <button
              disabled={organizationMutation.isPending}
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
            >
              Save name
            </button>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
          <div>
            <h2 className="font-semibold">
              Members{" "}
              <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {members.length}
              </span>
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Organization roles determine access across the workspace.
            </p>
          </div>
        </div>
        {membersQuery.isLoading ? (
          <Loading label="Loading members" />
        ) : membersQuery.error ? (
          <div className="p-5">
            <InlineError>{errorMessage(membersQuery.error)}</InlineError>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                    {member.display_name
                      .split(" ")
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {member.display_name}
                      {member.user_id === user?.id && (
                        <span className="ml-2 text-xs text-slate-400">You</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {member.email}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin ? (
                    <>
                      <label className="sr-only" htmlFor={`role-${member.id}`}>
                        Role for {member.display_name}
                      </label>
                      <select
                        id={`role-${member.id}`}
                        value={member.role}
                        onChange={(event) => {
                          clearFeedback();
                          roleMutation.mutate({
                            memberId: member.id,
                            role: event.target.value as Role,
                          });
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
                      >
                        {roleOptions.map((role) => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>
                      <button
                        aria-label={`Remove ${member.display_name}`}
                        onClick={() => {
                          clearFeedback();
                          removeMemberMutation.mutate(member.id);
                        }}
                        className="rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                      {
                        roleOptions.find((role) => role.value === member.role)
                          ?.label
                      }
                    </span>
                  )}
                </div>
              </div>
            ))}
            {members.length === 0 && (
              <p className="p-6 text-sm text-slate-500">No members yet.</p>
            )}
          </div>
        )}
      </section>

      {isAdmin && (
        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="font-semibold">Invite a teammate</h2>
          <p className="mt-1 text-sm text-slate-500">
            Invitations expire after seven days. In local development, the
            invitation link appears in backend logs.
          </p>
          <form
            className="mt-4 grid gap-3 md:grid-cols-[1fr_190px_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              clearFeedback();
              inviteMutation.mutate();
            }}
          >
            <label className="sr-only" htmlFor="invite-email">
              Email address
            </label>
            <input
              id="invite-email"
              type="email"
              required
              placeholder="teammate@company.com"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
            <label className="sr-only" htmlFor="invite-role">
              Invited role
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as Role)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            >
              {roleOptions.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
            <button
              disabled={inviteMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {inviteMutation.isPending ? "Sending…" : "Send invitation"}
            </button>
          </form>
          {(invitationsQuery.data?.length ?? 0) > 0 && (
            <div className="mt-5 divide-y divide-slate-100 rounded-lg border border-slate-100">
              {invitationsQuery.data?.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-3"
                >
                  <div>
                    <p className="text-sm font-medium">{invitation.email}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {
                        roleOptions.find(
                          (role) => role.value === invitation.role,
                        )?.label
                      }{" "}
                      · expires{" "}
                      {new Date(invitation.expires_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      clearFeedback();
                      revokeInvitationMutation.mutate(invitation.id);
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-rose-700"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {isAdmin && (
        <section className="mt-5 rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 p-5 sm:p-6">
            <h2 className="font-semibold">
              Teams{" "}
              <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {teams.length}
              </span>
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Create teams and add active organization members.
            </p>
          </div>
          <form
            className="grid gap-3 border-b border-slate-100 p-5 md:grid-cols-[1fr_1.2fr_auto] sm:p-6"
            onSubmit={(event) => {
              event.preventDefault();
              clearFeedback();
              teamMutation.mutate();
            }}
          >
            <label className="sr-only" htmlFor="team-name">
              Team name
            </label>
            <input
              id="team-name"
              required
              maxLength={120}
              placeholder="Team name"
              value={teamName}
              onChange={(event) => setTeamName(event.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
            <label className="sr-only" htmlFor="team-description">
              Team description
            </label>
            <input
              id="team-description"
              maxLength={300}
              placeholder="Short description (optional)"
              value={teamDescription}
              onChange={(event) => setTeamDescription(event.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
            <button
              disabled={teamMutation.isPending}
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
            >
              {teamMutation.isPending ? "Creating…" : "Create team"}
            </button>
          </form>
          <div className="divide-y divide-slate-100">
            {teams.map((team, index) => {
              const assigned = teamMembers[team.id] ?? [];
              const available = members.filter(
                (member) =>
                  !assigned.some((person) => person.user_id === member.user_id),
              );
              return (
                <article key={team.id} className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{team.name}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {team.description || "No description"} ·{" "}
                        {assigned.length} members
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        clearFeedback();
                        removeTeamMutation.mutate(team.id);
                      }}
                      className="text-xs font-medium text-slate-500 hover:text-rose-700"
                    >
                      Delete team
                    </button>
                  </div>
                  {assigned.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {assigned.map((person) => (
                        <li
                          key={person.user_id}
                          className="inline-flex items-center gap-2 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs text-slate-700"
                        >
                          {person.display_name}
                          <button
                            aria-label={`Remove ${person.display_name} from ${team.name}`}
                            onClick={() => {
                              clearFeedback();
                              removeTeamMemberMutation.mutate({
                                teamId: team.id,
                                userId: person.user_id,
                              });
                            }}
                            className="grid size-6 place-items-center rounded-full hover:bg-rose-100 hover:text-rose-700"
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {available.length > 0 && (
                    <form
                      className="mt-4 flex max-w-lg gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const userId = Number(teamUserIds[team.id]);
                        if (userId) {
                          clearFeedback();
                          addTeamMemberMutation.mutate({
                            teamId: team.id,
                            userId,
                          });
                        }
                      }}
                    >
                      <label
                        className="sr-only"
                        htmlFor={`team-user-${team.id}`}
                      >
                        Member to add to {team.name}
                      </label>
                      <select
                        id={`team-user-${team.id}`}
                        value={teamUserIds[team.id] ?? ""}
                        onChange={(event) =>
                          setTeamUserIds((previous) => ({
                            ...previous,
                            [team.id]: event.target.value,
                          }))
                        }
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Add organization member…</option>
                        {available.map((member) => (
                          <option key={member.user_id} value={member.user_id}>
                            {member.display_name} · {member.email}
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={
                          !teamUserIds[team.id] ||
                          addTeamMemberMutation.isPending
                        }
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
                      >
                        Add
                      </button>
                    </form>
                  )}
                  {teamMemberQueries[index]?.isLoading && (
                    <p className="mt-3 text-xs text-slate-400">
                      Loading members…
                    </p>
                  )}
                </article>
              );
            })}
            {teams.length === 0 && (
              <p className="p-6 text-sm text-slate-500">
                No teams yet. Create one above.
              </p>
            )}
          </div>
        </section>
      )}
      {!isAdmin && (
        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-semibold">Team directory</h2>
          <p className="mt-2 text-sm text-slate-500">
            Your access is read-only. Contact an organization admin to update
            members or teams.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {teams.map((team) => (
              <span
                key={team.id}
                className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                {team.name}
              </span>
            ))}
          </div>
        </section>
      )}
    </WorkspaceFrame>
  );
}
