import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/page";
import { mainButton } from "@/components/ui/button";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "No access" };

type NoAccessPageProps = {
  searchParams: Promise<{ reason?: string }>;
};

export default async function NoAccessPage({ searchParams }: NoAccessPageProps) {
  await requireRole("employee");
  const { reason } = await searchParams;

  let description = "This page is for another role. An admin can change your role if you need it.";
  if (reason === "off") {
    description = "That sample person's access is turned off. Turn it on again in the admin panel.";
  }

  return (
    <Page title="You can't open this" description={description}>
      <div>
        <Link href="/home" className={mainButton}>
          Go to your first page
        </Link>
      </div>
    </Page>
  );
}
