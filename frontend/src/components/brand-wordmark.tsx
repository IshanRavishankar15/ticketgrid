import Link from "next/link";

export function BrandWordmark({
  className = "",
  href = "/",
  homeLabel = false,
}: {
  className?: string;
  href?: string;
  homeLabel?: boolean;
}) {
  return (
    <Link
      aria-label={homeLabel ? "TicketGrid home" : undefined}
      className={`tg-wordmark ${className}`}
      href={href}
    >
      TicketGrid
    </Link>
  );
}
