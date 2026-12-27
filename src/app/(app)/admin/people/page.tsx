import type { Metadata } from "next";
import Link from "next/link";
import { InviteForm } from "@/components/admin/invite-form";
import { PeopleList } from "@/components/admin/people-list";
import { requireRole } from "@/lib/current-user";
import { getDisplayEmail } from "@/lib/demo-email";
import { getPeople } from "@/lib/people";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage() {
  const admin = await requireRole("admin");
  const people = await getPeople(admin.organizationId);

  // Send only what the list needs to the browser.
  const rows = people.map((person) => ({
    membershipId: person.membershipId,
    name: person.name,
    email: getDisplayEmail(person.email),
    role: person.role,
    status: person.status,
    inviteExpired: person.inviteExpired,
    isMe: person.userId === admin.userId,
  }));

  return (
    <section className="card flex flex-col gap-5">
      <h2 className="text-[22px]">People and roles</h2>
      {admin.isDemo && (
        <p className="rounded-[14px] bg-page px-4 py-3">
          This is the demo, so no email is sent and the people you add can&apos;t sign in. Everything here is deleted
          after a day. To invite real people,{" "}
          <Link href="/sign-in" className="font-semibold text-link underline">
            sign in to your own company
          </Link>
          .
        </p>
      )}
      <InviteForm isDemo={admin.isDemo} />
      <PeopleList people={rows} />
    </section>
  );
}
