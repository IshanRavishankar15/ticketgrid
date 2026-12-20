import { SLASettings } from "@/components/sla-settings";

export default async function SLAPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <SLASettings slug={slug} />;
}
