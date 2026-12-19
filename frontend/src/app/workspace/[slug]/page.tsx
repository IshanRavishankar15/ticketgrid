import { OrganizationOverview } from "@/components/workspace-landing";

export default async function OrganizationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OrganizationOverview slug={slug} />;
}
