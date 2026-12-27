import type { Metadata } from "next";
import { GuideForm } from "@/components/guides/guide-form";
import { Page } from "@/components/layout/page";
import { BackLink } from "@/components/ui/back-link";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Add a guide" };

export default async function NewGuidePage() {
  await requireRole("it_staff");
  return (
    <Page title="Add a guide" description="The agent uses it as soon as you save.">
      <BackLink href="/guides">Guides</BackLink>
      <GuideForm guideId={null} />
    </Page>
  );
}
