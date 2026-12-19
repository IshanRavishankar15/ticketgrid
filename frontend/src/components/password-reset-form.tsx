"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { InlineError } from "@/components/feedback";

export function PasswordResetRequestForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setMessage("");
        setPending(true);
        try {
          const result = await api<{ detail: string }>(
            "/api/auth/password-reset/",
            {
              method: "POST",
              body: JSON.stringify({ email }),
            },
          );
          setMessage(result.detail);
        } catch (requestError) {
          setError(errorMessage(requestError));
        } finally {
          setPending(false);
        }
      }}
    >
      {error && <InlineError>{error}</InlineError>}
      {message && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}
        </p>
      )}
      <label
        className="block space-y-1.5 text-sm font-medium text-slate-700"
        htmlFor="email"
      >
        Work email
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 font-normal outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
        />
      </label>
      <button
        disabled={pending}
        className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send reset instructions"}
      </button>
      <p className="text-center text-sm text-slate-500">
        <Link className="font-medium text-indigo-600" href="/login">
          Return to sign in
        </Link>
      </p>
    </form>
  );
}

export function PasswordResetConfirmForm() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setMessage("");
        setPending(true);
        try {
          const result = await api<{ detail: string }>(
            "/api/auth/password-reset/confirm/",
            {
              method: "POST",
              body: JSON.stringify({
                uid: params.get("uid"),
                token: params.get("token"),
                new_password: password,
              }),
            },
          );
          setMessage(result.detail);
        } catch (requestError) {
          setError(errorMessage(requestError));
        } finally {
          setPending(false);
        }
      }}
    >
      {error && <InlineError>{error}</InlineError>}
      {message && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}{" "}
          <Link className="font-semibold" href="/login">
            Sign in
          </Link>
        </p>
      )}
      <label
        className="block space-y-1.5 text-sm font-medium text-slate-700"
        htmlFor="password"
      >
        New password
        <input
          id="password"
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 font-normal outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
        />
      </label>
      <button
        disabled={pending || !params.get("uid") || !params.get("token")}
        className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Updating…" : "Set new password"}
      </button>
    </form>
  );
}

export function AcceptInvitationForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setPending(true);
        try {
          await api("/api/invitations/accept/", {
            method: "POST",
            body: JSON.stringify({
              token: params.get("token"),
              display_name: displayName,
              password,
            }),
          });
          router.push("/workspace");
        } catch (requestError) {
          setError(errorMessage(requestError));
        } finally {
          setPending(false);
        }
      }}
    >
      {error && <InlineError>{error}</InlineError>}
      {error.toLowerCase().includes("sign in") && params.get("token") && (
        <p className="text-sm text-slate-600">
          Already have an account?{" "}
          <Link
            className="font-semibold text-indigo-600"
            href={`/login?next=${encodeURIComponent(`/accept-invitation?token=${params.get("token")}`)}`}
          >
            Sign in to accept
          </Link>
        </p>
      )}
      <label
        className="block space-y-1.5 text-sm font-medium text-slate-700"
        htmlFor="display_name"
      >
        Your name
        <input
          id="display_name"
          required
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 font-normal outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
        />
      </label>
      <label
        className="block space-y-1.5 text-sm font-medium text-slate-700"
        htmlFor="password"
      >
        Create a password
        <input
          id="password"
          type="password"
          minLength={12}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 font-normal outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
        />
      </label>
      <button
        disabled={pending || !params.get("token")}
        className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Joining…" : "Accept invitation"}
      </button>
    </form>
  );
}
