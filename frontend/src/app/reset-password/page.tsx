import { Suspense } from "react";
import Link from "next/link";
import { PasswordResetConfirmForm } from "@/components/password-reset-form";

export default function ResetPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link className="text-sm font-semibold text-indigo-600" href="/">
          TicketGrid
        </Link>
        <h1 className="mt-8 text-2xl font-semibold text-slate-900">
          Choose a new password
        </h1>
        <p className="mb-6 mt-2 text-sm leading-6 text-slate-500">
          Use at least 12 characters. Your existing sessions will no longer
          work.
        </p>
        <Suspense
          fallback={
            <p className="text-sm text-slate-500">Loading reset link…</p>
          }
        >
          <PasswordResetConfirmForm />
        </Suspense>
      </section>
    </main>
  );
}
