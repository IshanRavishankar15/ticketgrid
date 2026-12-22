import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GuideBackButton, GuideShell } from "@/components/guide-shell";

export const metadata: Metadata = {
  title: "How to Use TicketGrid | User Guide",
  description:
    "Learn how to set up a TicketGrid workspace, submit and manage tickets, collaborate with your support team, and configure organization settings.",
};

const contents = [
  ["start", "Get started"],
  ["navigate", "Find your way around"],
  ["requester", "For requesters"],
  ["support", "For support teams"],
  ["admin", "For organization admins"],
  ["dashboards", "Dashboards and notifications"],
] as const;

function Step({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="relative pl-12">
      <span
        aria-hidden="true"
        className="absolute left-0 top-0 grid size-8 place-items-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700"
      >
        {number}
      </span>
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-1 text-sm leading-6 text-slate-600">{children}</div>
    </li>
  );
}

export default function HowToUsePage() {
  return (
    <GuideShell>
      <div className="mx-auto max-w-7xl px-6 py-10 sm:py-14 lg:px-10">
        <div className="mb-4">
          <GuideBackButton />
        </div>
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-700">
            TicketGrid user guide
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            How to use TicketGrid
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            A practical guide to setting up your workspace, following a request,
            and coordinating support work. Your available actions depend on your
            role in the organization.
          </p>
        </div>
        <div className="mt-10 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
          <nav
            aria-label="Guide contents"
            className="h-fit rounded-xl border border-slate-200 bg-white p-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
          >
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              In this guide
            </p>
            <ul className="mt-2 space-y-1">
              {contents.map(([id, label]) => (
                <li key={id}>
                  <a
                    className="block rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-indigo-600"
                    href={`#${id}`}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 space-y-5">
            <section
              id="start"
              className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-8"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                01 / First steps
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Get started
              </h2>
              <ol className="mt-6 space-y-6">
                <Step number="1" title="Create an account or sign in">
                  From the landing page, choose{" "}
                  <strong>Create workspace</strong> and enter your name, work
                  email, organization name, and password. The person who creates
                  a workspace becomes its organization admin. Existing users can
                  choose <strong>Sign in</strong>; password reset is available
                  from the sign-in page.
                </Step>
                <Step number="2" title="Open your workspace">
                  After signing in, choose a workspace from the workspace
                  selector. If you belong to only one organization, TicketGrid
                  opens it directly. Your role can differ between organizations.
                </Step>
                <Step
                  number="3"
                  title="Start with the overview or ticket queue"
                >
                  Use <strong>Overview</strong> for current service desk metrics
                  and a path into the queue. Choose <strong>Tickets</strong> to
                  search, filter, sort, and open requests. On smaller screens,
                  the workspace links are in the bottom navigation.
                </Step>
              </ol>
              <div className="mt-7 rounded-lg border border-indigo-100 bg-indigo-50/60 p-4">
                <p className="text-sm font-semibold text-indigo-950">
                  Workspace navigation at a glance
                </p>
                <div
                  aria-label="Overview, Tickets, People and Teams, Workflow Rules and SLA Policies for admins"
                  className="mt-3 flex flex-wrap gap-2"
                >
                  {[
                    "Overview",
                    "Tickets",
                    "People & Teams",
                    "Workflow Rules · admin",
                    "SLA Policies · admin",
                  ].map((item) => (
                    <span
                      className="rounded-md border border-indigo-100 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      key={item}
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            <section
              id="navigate"
              className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-8"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                02 / Workspace map
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Find your way around
              </h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  [
                    "Overview",
                    "Ticket totals, status and priority distributions, workload and service metrics.",
                  ],
                  [
                    "Tickets",
                    "Search by ticket details, filter by status and priority, sort results, and switch between list and board views.",
                  ],
                  [
                    "People & Teams",
                    "Review organization members and teams. Admins can invite people, change roles, create teams, and manage team membership.",
                  ],
                  [
                    "Workflow Rules · admins",
                    "Choose which built-in ticket status transitions are allowed and which support roles may use them.",
                  ],
                  [
                    "SLA Policies · admins",
                    "Set enabled response and resolution targets for each priority.",
                  ],
                  [
                    "Notifications",
                    "Open the bell in the header to see recent ticket activity and visit the related ticket.",
                  ],
                ].map(([title, body]) => (
                  <div
                    className="rounded-lg border border-slate-100 bg-slate-50/70 p-4"
                    key={title}
                  >
                    <h3 className="text-sm font-semibold">{title}</h3>
                    <p className="mt-1.5 text-sm leading-5 text-slate-600">
                      {body}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section
              id="requester"
              className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-8"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                03 / Requester
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Submit a request and follow progress
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Requesters can create tickets and access their own requests,
                public replies, and progress updates.
              </p>
              <ol className="mt-6 space-y-6">
                <Step number="1" title="Create a ticket">
                  Open <strong>Tickets</strong>, choose{" "}
                  <strong>Create ticket</strong>, then enter a clear title,
                  helpful description, and priority. Submit the form to create
                  the request.
                </Step>
                <Step number="2" title="Check status and updates">
                  Open your ticket from the queue to review its status,
                  priority, public conversation, activity, and any response or
                  resolution deadlines shown for it.
                </Step>
                <Step number="3" title="Reply with useful details">
                  Use the comment box to send a public reply. Add information
                  that helps the support team investigate or confirm a
                  resolution. Requesters cannot see internal support notes.
                </Step>
              </ol>
            </section>

            <section
              id="support"
              className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-8"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                04 / Support agent and team lead
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Coordinate work through resolution
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Support agents and team leads can work tickets, while team leads
                can also review workload and SLA escalations in workspace
                reporting.
              </p>
              <ol className="mt-6 space-y-6">
                <Step number="1" title="Find the next ticket">
                  In <strong>Tickets</strong>, search or filter by status and
                  priority. Support members can also filter to unassigned
                  tickets or tickets assigned to themselves. Sorting and
                  pagination apply in list and board views; the board shows the
                  current filtered page.
                </Step>
                <Step number="2" title="Take ownership">
                  Open a ticket to review its details. Claim an unassigned
                  ticket or set its assignee, team, category, priority, and
                  status as your access allows.
                </Step>
                <Step number="3" title="Collaborate in context">
                  Add public comments for the requester or select the internal
                  note option for support-only discussion. Support members can
                  mention colleagues and attach PDF, TXT, PNG, or JPG files (up
                  to 10 MB each; up to five files per comment).
                </Step>
                <Step number="4" title="Update status and track targets">
                  Use the status control to move work forward. The
                  organization’s Workflow Rules govern allowed transitions.
                  Review the ticket’s response and resolution deadlines and the
                  activity history as work progresses.
                </Step>
              </ol>
              <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-950">
                <strong>Note:</strong> If a ticket changed after you opened it,
                TicketGrid refreshes it after a conflict so you can review the
                latest information before retrying.
              </p>
            </section>

            <section
              id="admin"
              className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-8"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                05 / Organization admin
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Set up your organization
              </h2>
              <ol className="mt-6 space-y-6">
                <Step
                  number="1"
                  title="Invite colleagues and choose their roles"
                >
                  Open <strong>People &amp; Teams</strong>, enter a teammate’s
                  email, select a role, and send the invitation. Invitations
                  expire after seven days. Invitees use the invitation link to
                  join; local development prints the link in backend logs.
                </Step>
                <Step number="2" title="Organize support teams">
                  In <strong>People &amp; Teams</strong>, create a team with a
                  name and optional description, then add active organization
                  members. Teams help identify who owns support work.
                </Step>
                <Step number="3" title="Set Workflow Rules">
                  Open <strong>Workflow Rules</strong> to allow or block
                  transitions between the six built-in statuses: New, Open, In
                  progress, Waiting for customer, Resolved, and Closed.
                  Configure which support roles can make each allowed
                  transition.
                </Step>
                <Step number="4" title="Configure SLA targets">
                  Open <strong>SLA Policies</strong> and set response and
                  resolution targets for Low, Normal, High, and Urgent
                  priorities. Targets use elapsed time, 24 hours a day and seven
                  days a week. New tickets and tickets whose priority changes
                  use the current policy; existing deadlines are not rewritten
                  when a policy is edited.
                </Step>
              </ol>
            </section>

            <section
              id="dashboards"
              className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-8"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                06 / Keep up to date
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Dashboards and notifications
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                The overview dashboard reports ticket totals, active and
                unassigned work, status and priority distribution, workload, SLA
                compliance, and average resolution time. Requesters’ analytics
                are restricted to their own tickets. Use the notification bell
                in the workspace header to review recent activity; selecting a
                notification opens its ticket and marks the notification as
                read.
              </p>
            </section>
          </div>
        </div>
      </div>
    </GuideShell>
  );
}
