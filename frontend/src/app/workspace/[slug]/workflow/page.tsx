import { WorkflowSettings } from "@/components/workflow-settings";

export default async function WorkflowPage({
  params,
}: PageProps<"/workspace/[slug]/workflow">) {
  const { slug } = await params;
  return <WorkflowSettings slug={slug} />;
}
