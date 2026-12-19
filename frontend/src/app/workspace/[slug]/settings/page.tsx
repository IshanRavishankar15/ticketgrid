import { OrganizationSettings } from "@/components/organization-settings";

export default async function OrganizationSettingsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OrganizationSettings slug={slug} />;
}
