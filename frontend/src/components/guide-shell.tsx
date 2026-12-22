"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { BrandWordmark } from "@/components/brand-wordmark";
import { WorkspaceFrame, useCurrentUser } from "@/components/workspace-shell";

export function GuideShell({ children }: { children: ReactNode }) {
  const current = useCurrentUser();
  const organization = current.data?.user.organizations[0];

  if (current.data) {
    return (
      <WorkspaceFrame slug={organization?.slug} showWorkspaceNavigation={false}>
        {children}
      </WorkspaceFrame>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 lg:px-10">
          <BrandWordmark homeLabel />
          <nav
            aria-label="Main navigation"
            className="flex items-center gap-2 sm:gap-4"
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
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}

export function GuideBackButton() {
  const router = useRouter();
  const current = useCurrentUser();
  const organization = current.data?.user.organizations[0];
  const destination = current.data
    ? organization
      ? `/workspace/${organization.slug}`
      : "/workspace"
    : "/";

  return (
    <button
      className="tg-button tg-button-quiet -ml-3 min-h-9 px-3 text-sm"
      disabled={current.isLoading}
      onClick={() => router.push(destination)}
      type="button"
    >
      <span aria-hidden="true">←</span> Back
    </button>
  );
}
