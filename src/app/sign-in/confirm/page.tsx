// The sign-in link in the email opens this page. The person presses the button
// to finish. See the note in src/lib/auth.ts for why there is a button.

import type { Metadata } from "next";
import { confirmSignInLink } from "@/actions/auth-actions";
import { SmallPage } from "@/components/layout/small-page";
import { SubmitButton } from "@/components/ui/button";

export const metadata: Metadata = { title: "Finish signing in" };

type ConfirmPageProps = {
  searchParams: Promise<{ token?: string }>;
};

export default async function ConfirmPage({ searchParams }: ConfirmPageProps) {
  const { token } = await searchParams;
  return (
    <SmallPage title="Finish signing in">
      <p className="text-muted">Press the button to sign in on this device.</p>
      <form action={confirmSignInLink} className="flex flex-col">
        <input type="hidden" name="token" value={token} />
        <SubmitButton>Sign in to Helpdesk</SubmitButton>
      </form>
    </SmallPage>
  );
}
