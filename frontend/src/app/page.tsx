import Link from "next/link";

const features = [
  {
    number: "01",
    title: "Every request, in context",
    body: "Bring ownership, priorities, and next steps into one shared view.",
  },
  {
    number: "02",
    title: "Teams move together",
    body: "Give people a clear path from first response to resolution.",
  },
  {
    number: "03",
    title: "Work stays visible",
    body: "Build a reliable record of decisions, updates, and outcomes.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <Link
          aria-label="TicketGrid home"
          className="flex items-center gap-3 font-semibold tracking-tight"
          href="/"
        >
          <span className="grid size-9 place-items-center rounded-xl bg-[#4b55d2] text-lg font-bold text-white">
            T
          </span>
          <span className="text-lg">ticketgrid</span>
        </Link>
        <nav
          aria-label="Account navigation"
          className="flex items-center gap-4 text-sm"
        >
          <Link
            className="font-medium text-slate-600 hover:text-indigo-600"
            href="/login"
          >
            Sign in
          </Link>
          <Link
            className="rounded-lg bg-[#4b55d2] px-4 py-2.5 font-semibold text-white hover:bg-[#3540b7]"
            href="/register"
          >
            Create workspace
          </Link>
        </nav>
      </header>

      <section className="mx-auto grid w-full max-w-7xl items-center gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_.95fr] lg:px-10 lg:pb-28 lg:pt-24">
        <div>
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#dfe3ff] bg-[#f0f1ff] px-3 py-1.5 text-xs font-semibold uppercase tracking-[.12em] text-[#4b55d2]">
            <span className="size-1.5 rounded-full bg-[#4b55d2]" /> Service
            work, connected
          </p>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.06] tracking-[-.045em] sm:text-6xl lg:text-[4.5rem]">
            Good support starts with{" "}
            <span className="text-[#4b55d2]">shared context.</span>
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-[#64748b]">
            TicketGrid brings requests, teams, and meaningful progress into one
            calm place to work.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              className="rounded-lg bg-[#4b55d2] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#3540b7]"
              href="/register"
            >
              Create your workspace
            </Link>
            <span className="text-sm text-[#64748b]">
              A service desk built for people working together
            </span>
          </div>
        </div>

        <div
          aria-label="Illustration of a service request workspace"
          className="relative mx-auto w-full max-w-xl"
        >
          <div className="absolute -right-10 -top-12 size-56 rounded-full bg-[#e9eaff] blur-3xl" />
          <div className="relative rounded-2xl border border-[#e7ebf1] bg-white p-5 shadow-[0_28px_80px_-36px_rgba(35,46,112,.35)] sm:p-7">
            <div className="flex items-center justify-between border-b border-[#edf0f5] pb-5">
              <div>
                <p className="text-xs font-medium text-[#8995a8]">
                  MONDAY, MAY 12
                </p>
                <h2 className="mt-1 text-lg font-semibold">Team overview</h2>
              </div>
              <div className="flex -space-x-2" aria-label="Three team members">
                <span className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#dce9f8] text-[10px] font-semibold text-[#385778]">
                  AM
                </span>
                <span className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#f8e2d7] text-[10px] font-semibold text-[#8d5339]">
                  JL
                </span>
                <span className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#e3e1fb] text-[10px] font-semibold text-[#514a9c]">
                  +4
                </span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 py-5">
              <div className="rounded-xl bg-[#f7f8fc] p-3">
                <p className="text-xs text-[#8995a8]">Open</p>
                <p className="mt-2 text-2xl font-semibold">—</p>
              </div>
              <div className="rounded-xl bg-[#f7f8fc] p-3">
                <p className="text-xs text-[#8995a8]">In progress</p>
                <p className="mt-2 text-2xl font-semibold">—</p>
              </div>
              <div className="rounded-xl bg-[#f7f8fc] p-3">
                <p className="text-xs text-[#8995a8]">Resolved</p>
                <p className="mt-2 text-2xl font-semibold">—</p>
              </div>
            </div>
            <div className="space-y-3">
              {[
                ["Account access", "Waiting for assignment", "#c6c9d9"],
                ["Laptop setup", "Team · IT Operations", "#b5b8f4"],
                ["Billing question", "Recently updated", "#f4c8ac"],
              ].map(([title, detail, color]) => (
                <div
                  className="flex items-center gap-3 rounded-xl border border-[#edf0f5] p-3.5"
                  key={title}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{title}</p>
                    <p className="mt-1 text-xs text-[#8995a8]">{detail}</p>
                  </div>
                  <span className="text-xs text-[#a1aabd]">•••</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-xs text-[#a1aabd]">
              A preview of the workspace ahead · no live data yet
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-[#e7ebf1] bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-11 sm:grid-cols-3 lg:px-10">
          {features.map((feature) => (
            <article key={feature.number} className="flex gap-4">
              <span className="mt-0.5 text-xs font-semibold tracking-wide text-[#7883df]">
                {feature.number}
              </span>
              <div>
                <h3 className="text-sm font-semibold">{feature.title}</h3>
                <p className="mt-2 max-w-xs text-sm leading-6 text-[#64748b]">
                  {feature.body}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <footer className="mx-auto flex max-w-7xl justify-between px-6 py-6 text-xs text-[#8995a8] lg:px-10">
        <span>TicketGrid</span>
        <span>Service work, in sync.</span>
      </footer>
    </main>
  );
}
