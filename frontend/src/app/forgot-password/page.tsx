import { Suspense } from "react";
import Link from "next/link";
import { PasswordResetRequestForm } from "@/components/password-reset-form";

export default function ForgotPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-5 py-12">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link className="text-sm font-semibold text-indigo-600" href="/">
          TicketGrid
        </Link>
        <h1 className="mt-8 text-2xl font-semibold text-slate-900">
          Reset your password
        </h1>
        <p className="mb-6 mt-2 text-sm leading-6 text-slate-500">
          Enter your account email and we’ll send password reset instructions if
          it matches an account.
        </p>
        <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
          <PasswordResetRequestForm />
        </Suspense>
      </section>
    </main>
  );
}
