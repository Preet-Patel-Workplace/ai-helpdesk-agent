import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideForm } from "@/components/guides/guide-form";
import { Page } from "@/components/layout/page";
import { BackLink } from "@/components/ui/back-link";
import { requireRole } from "@/lib/current-user";
import { getGuide } from "@/lib/guides";

export const metadata: Metadata = { title: "Change a guide" };

export default async function EditGuidePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("it_staff");
  const guide = await getGuide(user.organizationId, (await params).id);
  if (!guide) {
    notFound();
  }
  return (
    <Page title="Change a guide" description="The agent uses the new text as soon as you save.">
      <BackLink href={"/guides/" + guide.id}>Back to the guide</BackLink>
      <GuideForm guideId={guide.id} guide={guide} />
    </Page>
  );
}
