import { notFound } from "next/navigation";
import { TicketDetail } from "@/components/ticket-workspace";

export default async function TicketDetailPage({
  params,
}: PageProps<"/workspace/[slug]/tickets/[ticketId]">) {
  const { slug, ticketId } = await params;
  if (!/^\d+$/.test(ticketId)) notFound();
  return <TicketDetail slug={slug} ticketId={Number(ticketId)} />;
}
