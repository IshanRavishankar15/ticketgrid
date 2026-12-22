import Link from "next/link";
import { BrandWordmark } from "@/components/brand-wordmark";
import { RedirectIfAuthenticated } from "@/components/workspace-shell";

const features = [
  {
    label: "01 / INTAKE",
    title: "One queue for every request",
    body: "Create, search, filter, sort, and review tickets in list or board view. Requesters follow their own requests; support teams see the work they are allowed to manage.",
  },
  {
    label: "02 / COLLABORATION",
    title: "Keep the conversation with the work",
    body: "Reply publicly, add private support notes, mention colleagues, attach files, and follow a ticket’s activity history in one place.",
  },
  {
    label: "03 / OWNERSHIP",
    title: "Make the next step clear",
    body: "Support members can claim or assign work, set a team and category, and move tickets through the organization’s configured status transitions.",
  },
  {
    label: "04 / VISIBILITY",
    title: "See service work at a glance",
    body: "Workspace dashboards summarize ticket volume, status, priority, workload, SLA performance, and resolution time, with requester data scoped to their own tickets.",
  },
];

const sampleTickets = [
  {
    key: "TG-104",
    title: "New starter needs VPN access",
    status: "In progress",
    priority: "High",
    owner: "IT support",
  },
  {
    key: "TG-103",
    title: "Update finance laptop software",
    status: "Waiting for customer",
    priority: "Normal",
    owner: "Morgan Lee",
  },
  {
    key: "TG-102",
    title: "Request access to analytics",
    status: "Open",
    priority: "Urgent",
    owner: "Unassigned",
  },
];

function WorkspacePreview() {
  return (
    <div
      aria-label="Illustrative preview of the TicketGrid ticket workspace"
      className="relative mx-auto w-full max-w-2xl"
    >
      <div
        aria-hidden="true"
        className="absolute -inset-8 rounded-[2rem] bg-indigo-100/70 blur-3xl"
      />
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_28px_80px_-36px_rgba(35,46,112,.4)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-sm font-bold text-white"
            >
              T
            </span>
            <div>
              <p className="text-xs text-slate-500">NORTHSTAR · SERVICE DESK</p>
              <p className="mt-0.5 font-semibold">Tickets</p>
            </div>
          </div>
          <span className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white">
            + Create ticket
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50/70 p-4 sm:gap-3 sm:p-5">
          {[
            ["Open", "18"],
            ["Unassigned", "4"],
            ["Resolved", "32"],
          ].map(([label, value]) => (
            <div
              className="rounded-xl border border-slate-100 bg-white p-3 sm:p-4"
              key={label}
            >
              <p className="text-[11px] text-slate-500 sm:text-xs">{label}</p>
              <p className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
                {value}
              </p>
            </div>
          ))}
        </div>
        <div className="px-4 py-3 sm:px-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Recent requests</p>
            <span className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-500">
              Search · Filter · Sort
            </span>
          </div>
          {sampleTickets.map((ticket) => (
            <div
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-slate-100 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              key={ticket.key}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold sm:text-sm">
                  <span className="mr-2 font-mono text-[10px] text-indigo-600">
                    {ticket.key}
                  </span>
                  {ticket.title}
                </p>
                <p className="mt-1 text-[10px] text-slate-500 sm:text-xs">
                  {ticket.owner}
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600">
                {ticket.status}
              </span>
              <span
                className={`hidden text-xs font-semibold sm:block ${ticket.priority === "Urgent" ? "text-rose-600" : ticket.priority === "High" ? "text-amber-600" : "text-slate-500"}`}
              >
                {ticket.priority}
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 text-[10px] text-slate-500 sm:px-5 sm:text-xs">
          <span>List and board views · Ticket history · SLA deadlines</span>
          <span className="font-medium text-indigo-700">
            Illustrative sample data
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <RedirectIfAuthenticated>
      <main className="min-h-screen overflow-hidden">
        <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-5 lg:px-10">
          <BrandWordmark homeLabel />
          <nav
            aria-label="Main navigation"
            className="flex items-center gap-2 text-sm sm:gap-4"
          >
            <Link
              className="tg-button tg-button-quiet min-h-10 px-3"
              href="/login"
            >
              Sign in
            </Link>
            <Link className="tg-button tg-button-primary" href="/register">
              Create workspace
            </Link>
          </nav>
        </header>

        <section className="mx-auto grid w-full max-w-7xl items-center gap-12 px-6 pb-20 pt-12 lg:grid-cols-[.95fr_1.05fr] lg:gap-14 lg:px-10 lg:pb-28 lg:pt-20">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-[.12em] text-indigo-700">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-indigo-600"
              />
              A collaborative service desk
            </p>
            <h1 className="max-w-2xl text-5xl font-semibold leading-[1.06] tracking-[-.045em] sm:text-6xl lg:text-[4.25rem]">
              Support work,{" "}
              <span className="text-[#4b55d2]">
                clear from start to finish.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
              TicketGrid gives organizations one place to receive service
              requests, coordinate the people working on them, and keep
              requesters informed through resolution.
            </p>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500">
              Built for internal service teams and the people they support:
              requesters, support agents, team leads, and organization admins.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                className="tg-button tg-button-primary min-h-11 px-5"
                href="/register"
              >
                Create your workspace
              </Link>
              <Link
                className="tg-button tg-button-secondary min-h-11 px-5"
                href="/how-to-use"
              >
                Explore the user guide <span aria-hidden="true">→</span>
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Workspace creators become organization admins. Invite colleagues
              when you’re ready.
            </p>
          </div>
          <WorkspacePreview />
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-6 py-16 lg:px-10 lg:py-20">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-700">
                A calmer way to coordinate
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                Less chasing for updates. More clarity on what happens next.
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-600">
                Requests, ownership, conversations, and service targets often
                end up scattered across inboxes and chats. TicketGrid keeps the
                important context attached to each ticket and gives every role a
                workspace suited to its work.
              </p>
            </div>
            <div className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
              {features.map((feature) => (
                <article
                  key={feature.label}
                  className="border-t-2 border-indigo-100 pt-4"
                >
                  <p className="text-[10px] font-bold tracking-[.14em] text-indigo-700">
                    {feature.label}
                  </p>
                  <h3 className="mt-3 text-base font-semibold">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {feature.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-10 px-6 py-16 lg:grid-cols-2 lg:items-center lg:px-10 lg:py-20">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-700">
              Designed around real roles
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              Everyone sees the work they need.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600">
              Roles belong to each organization membership, so the same person
              can have a different role in another workspace. Access is enforced
              by the application, including ticket and conversation visibility.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              [
                "Requester",
                "Submit requests, follow their progress, and reply publicly.",
              ],
              [
                "Support agent",
                "Claim and manage tickets, coordinate ownership, and add internal notes.",
              ],
              [
                "Team lead",
                "Work tickets and review team workload and SLA escalations.",
              ],
              [
                "Organization admin",
                "Manage members, teams, Workflow Rules, and SLA Policies.",
              ],
            ].map(([role, description]) => (
              <div
                className="rounded-xl border border-slate-200 bg-white p-4"
                key={role}
              >
                <h3 className="text-sm font-semibold">{role}</h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-600">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#20265f] text-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-5 px-6 py-12 sm:flex-row sm:items-center sm:justify-between lg:px-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-200">
                Ready to get started?
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                Give your team a shared place to move requests forward.
              </h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                className="tg-button border border-indigo-300/50 text-white hover:bg-white/10"
                href="/how-to-use"
              >
                Read the guide
              </Link>
            </div>
          </div>
        </section>
        <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-slate-500 lg:px-10">
          <BrandWordmark className="text-base" homeLabel />
        </footer>
      </main>
    </RedirectIfAuthenticated>
  );
}
