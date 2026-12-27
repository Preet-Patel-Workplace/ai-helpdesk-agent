// Asks for a name the first time someone signs in after an invite.

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { saveName } from "@/actions/auth-actions";
import { SmallPage } from "@/components/layout/small-page";
import { SubmitButton } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/current-user";

export const metadata: Metadata = { title: "Your name" };

export default async function YourNamePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  if (user.name !== "") {
    redirect("/home");
  }

  return (
    <SmallPage title={"Welcome to " + user.organizationName}>
      <form action={saveName} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="name" className="font-semibold">
            Your full name
          </label>
          <input id="name" name="name" required maxLength={80} autoComplete="name" className="field w-full" />
          <p className="text-[15px] text-muted">IT staff see this name on your tickets.</p>
        </div>
        <SubmitButton>Continue</SubmitButton>
      </form>
    </SmallPage>
  );
}
