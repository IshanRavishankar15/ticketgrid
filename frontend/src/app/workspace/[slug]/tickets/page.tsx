import { TicketList } from "@/components/ticket-workspace";

export default async function TicketsPage({
  params,
}: PageProps<"/workspace/[slug]/tickets">) {
  const { slug } = await params;
  return <TicketList slug={slug} />;
}
