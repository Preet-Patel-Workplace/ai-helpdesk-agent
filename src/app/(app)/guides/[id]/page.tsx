// One guide. Employees can open it too, because answers link to it.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setGuideRetiredAction } from "@/actions/guide-actions";
import { Page } from "@/components/layout/page";
import { NumberedSteps } from "@/components/tickets/bubbles";
import { BackLink } from "@/components/ui/back-link";
import { mainButton, quietButton, SubmitButton } from "@/components/ui/button";
import { requireRole } from "@/lib/current-user";
import { getGuide } from "@/lib/guides";
import { hasRole } from "@/lib/roles";

export const metadata: Metadata = { title: "Guide" };

export default async function GuidePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("employee");
  const guide = await getGuide(user.organizationId, (await params).id);
  if (!guide) {
    notFound();
  }
  const canEdit = hasRole(user.role, "it_staff");

  return (
    <Page title={guide.title} description="From your company's IT guides.">
      {canEdit ? <BackLink href="/guides">Guides</BackLink> : <BackLink href="/tickets">My tickets</BackLink>}
      {guide.isRetired && (
        <p className="max-w-[780px] rounded-[14px] bg-waiting px-4 py-3 font-medium text-waiting-ink">
          This guide is retired. It may be out of date, and the agent doesn&apos;t use it anymore.
        </p>
      )}
      <section className="card flex max-w-[780px] flex-col gap-4 [overflow-wrap:anywhere]">
        <p className="whitespace-pre-wrap">{guide.description}</p>
        <NumberedSteps steps={guide.steps} />
      </section>
      {canEdit && (
        <div className="flex flex-wrap gap-3">
          <Link href={`/guides/${guide.id}/edit`} className={mainButton}>
            Change this guide
          </Link>
          <form action={setGuideRetiredAction.bind(null, guide.id, !guide.isRetired)}>
            <SubmitButton className={quietButton}>{guide.isRetired ? "Bring back" : "Retire"}</SubmitButton>
          </form>
        </div>
      )}
    </Page>
  );
}
