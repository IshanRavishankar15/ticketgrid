import Link from "next/link";
import { Suspense } from "react";

import { AuthForm } from "@/components/auth-form";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const register = mode === "register";
  return (
    <main className="flex min-h-screen bg-white">
      <section className="relative hidden flex-1 overflow-hidden bg-[#22294f] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 top-16 size-96 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-24 size-96 rounded-full bg-cyan-300/10 blur-3xl" />
        <Link
          className="relative flex items-center gap-3 font-semibold"
          href="/"
        >
          <span className="grid size-9 place-items-center rounded-xl bg-white text-lg font-bold text-indigo-700">
            T
          </span>
          <span className="text-lg">ticketgrid</span>
        </Link>
        <div className="relative max-w-xl pb-10">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[.18em] text-indigo-200">
            Service work, in sync
          </p>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-[-.04em]">
            A clear path from request to resolution.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-indigo-100/75">
            Bring your organization, teams, and support conversations into one
            dependable workspace.
          </p>
          <div className="mt-10 flex items-center gap-3 text-sm text-indigo-100/80">
            <span className="flex -space-x-2">
              {["bg-[#9dc6ee]", "bg-[#f3bb9f]", "bg-[#b9b5f3]"].map((color) => (
                <span
                  key={color}
                  className={`size-8 rounded-full border-2 border-[#22294f] ${color}`}
                />
              ))}
            </span>
            <span>Built for teams that work together</span>
          </div>
        </div>
        <p className="relative text-xs text-indigo-200/65">
          TicketGrid · Collaborative service desk
        </p>
      </section>
      <section className="flex w-full items-center justify-center px-6 py-12 lg:w-[540px] lg:px-14">
        <div className="w-full max-w-sm">
          <Link
            className="mb-12 flex items-center gap-3 font-semibold text-slate-800 lg:hidden"
            href="/"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
              T
            </span>
            <span className="text-lg">ticketgrid</span>
          </Link>
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-600">
              {register ? "Get started" : "Welcome back"}
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              {register ? "Create your workspace" : "Sign in to TicketGrid"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {register
                ? "Start with your organization and invite your team as you grow."
                : "Pick up where your team left off."}
            </p>
          </div>
          <Suspense
            fallback={
              <p className="text-sm text-slate-500">Loading sign-in form…</p>
            }
          >
            <AuthForm mode={mode} />
          </Suspense>
          <p className="mt-7 text-center text-sm text-slate-500">
            {register ? "Already have an account? " : "New to TicketGrid? "}
            <Link
              className="font-semibold text-indigo-600 hover:text-indigo-700"
              href={register ? "/login" : "/register"}
            >
              {register ? "Sign in" : "Create a workspace"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
