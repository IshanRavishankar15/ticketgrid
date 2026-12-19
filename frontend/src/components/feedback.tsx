export function InlineError({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
      role="alert"
    >
      {children}
    </p>
  );
}

export function Loading({
  label = "Loading your workspace",
}: {
  label?: string;
}) {
  return (
    <div
      className="grid min-h-48 place-items-center text-sm text-slate-500"
      role="status"
    >
      {label}…
    </div>
  );
}
