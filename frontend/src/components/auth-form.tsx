"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, type FieldError } from "react-hook-form";
import React from "react";
import { z } from "zod";

import { api, errorMessage } from "@/lib/api";
import type { CurrentUser } from "@/lib/types";
import { InlineError } from "@/components/feedback";

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1, "Enter your password."),
});

const registerSchema = z.object({
  display_name: z.string().trim().min(2, "Enter your name."),
  email: z.email(),
  organization_name: z.string().trim().min(2, "Enter an organization name."),
  password: z.string().min(12, "Use at least 12 characters."),
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

function Field({
  label,
  error,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
}) {
  const id = props.id ?? props.name;
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-slate-700" htmlFor={id}>
        {label}
      </label>
      <input
        {...props}
        id={id}
        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
      />
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = React.useState("");
  const isRegister = mode === "register";
  const form = useForm<LoginValues | RegisterValues>({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
    defaultValues: isRegister
      ? { display_name: "", email: "", organization_name: "", password: "" }
      : { email: "", password: "" },
  });
  const mutation = useMutation({
    mutationFn: (values: LoginValues | RegisterValues) =>
      api<{ user: CurrentUser }>(`/api/auth/${mode}/`, {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: ({ user }) => {
      queryClient.setQueryData(["current-user"], { user });
      const next = searchParams.get("next");
      router.replace(
        next?.startsWith("/") && !next.startsWith("//") ? next : "/workspace",
      );
    },
    onError: (error) => setServerError(errorMessage(error)),
  });

  const errors = form.formState.errors as {
    display_name?: FieldError;
    organization_name?: FieldError;
    email?: FieldError;
    password?: FieldError;
  };
  return (
    <form
      className="space-y-5"
      onSubmit={form.handleSubmit((values) => {
        setServerError("");
        mutation.mutate(values);
      })}
    >
      {serverError && <InlineError>{serverError}</InlineError>}
      {isRegister && (
        <>
          <Field
            label="Your name"
            autoComplete="name"
            {...form.register("display_name")}
            error={errors.display_name?.message}
          />
          <Field
            label="Organization"
            autoComplete="organization"
            {...form.register("organization_name")}
            error={errors.organization_name?.message}
          />
        </>
      )}
      <Field
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        {...form.register("email")}
        error={errors.email?.message}
      />
      <div className="space-y-1.5">
        <Field
          label="Password"
          type="password"
          autoComplete={isRegister ? "new-password" : "current-password"}
          {...form.register("password")}
          error={errors.password?.message}
        />
        {!isRegister && (
          <div className="text-right">
            <Link
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              href="/forgot-password"
            >
              Forgot password?
            </Link>
          </div>
        )}
      </div>
      <button
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-70"
        disabled={mutation.isPending}
        type="submit"
      >
        {mutation.isPending
          ? "Please wait…"
          : isRegister
            ? "Create workspace"
            : "Sign in"}
      </button>
      <p className="text-center text-xs leading-5 text-slate-500">
        By continuing, you agree to keep your workspace secure and respect your
        organization’s access policies.
      </p>
    </form>
  );
}
