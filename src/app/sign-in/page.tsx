import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SmallPage } from "@/components/layout/small-page";
import { SignInForm } from "@/components/sign-in-form";
import { getCurrentUser } from "@/lib/current-user";

export const metadata: Metadata = { title: "Sign in" };

type SignInPageProps = {
  searchParams: Promise<{ email?: string; problem?: string }>;
};

// Other pages send people here with ?problem=link or ?problem=demo-limit
function getProblemText(problem?: string): string | undefined {
  if (problem === "link") {
    return "That link has already been used or has run out. Ask for a new one below.";
  }
  if (problem === "demo-limit") {
    return "The demo was opened many times from this network. Try again in an hour.";
  }
  return undefined;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const user = await getCurrentUser();
  // Demo visitors can still sign in to their own company from here.
  if (user && !user.isDemo) {
    redirect("/home");
  }

  const { email, problem } = await searchParams;
  return (
    <SmallPage title="Sign in">
      <p className="text-muted">There is no password. We email you a link that signs you in.</p>
      <SignInForm email={email} problem={getProblemText(problem)} />
      <p className="border-t border-line pt-5 text-[15px] text-muted">
        No account? Ask your IT team for an invite, or{" "}
        <Link href="/" className="font-semibold text-link underline">
          try the demo
        </Link>
        .
      </p>
    </SmallPage>
  );
}
