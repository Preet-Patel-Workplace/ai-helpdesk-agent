import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/page";
import { mainButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/current-user";
import { getGuides } from "@/lib/guides";

export const metadata: Metadata = { title: "Guides" };

export default async function GuidesPage() {
  const user = await requireRole("it_staff");
  const guides = await getGuides(user.organizationId);
  return (
    <Page title="Guides" description="The how-to articles the agent answers from.">
      <div>
        <Link href="/guides/new" className={mainButton}>
          Add a guide
        </Link>
      </div>
      {guides.length === 0 ? (
        <EmptyState title="No guides yet">
          The agent can only answer from guides. Until you add some, every ticket goes to IT staff.
        </EmptyState>
      ) : (
        <ul className="card !py-2">
          {guides.map((guide) => (
            <li key={guide.id} className="border-t border-line first:border-t-0">
              <Link href={"/guides/" + guide.id} className="group block py-4 [overflow-wrap:anywhere]">
                <div className="font-semibold group-hover:underline">
                  {guide.title}
                  {guide.isRetired && <span className="font-normal text-muted"> (retired)</span>}
                </div>
                <div className="line-clamp-2 text-[15px] text-muted">{guide.description}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
