"use server";

// Signing in and out. These functions run on the server when a form is sent.

import { isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import * as z from "zod";
import type { FormResult } from "@/components/ui/form-message";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { getCurrentUser } from "@/lib/current-user";
import { createDemoCompany, findDemoUserId } from "@/lib/demo";
import { isEmailSetUp } from "@/lib/email";
import { canGetSignInLink, setUpOwnerCompany } from "@/lib/people";
import { getIpAddress, isUnderLimit } from "@/lib/rate-limit";
import { isRole } from "@/lib/roles";

// Step 1 of signing in: the person types their email and we send them a link.
export async function requestSignInLink(previous: FormResult, form: FormData): Promise<FormResult> {
  const result = z.email().max(254).toLowerCase().safeParse(form.get("email"));
  if (!result.success) {
    return { error: "Enter your full email address, like name@company.com." };
  }
  if (!isEmailSetUp()) {
    return { error: "Email isn't set up on this site yet, so no link can be sent." };
  }

  const email = result.data;
  const requestHeaders = await headers();
  const ipAllowed = await isUnderLimit("link-ip:" + getIpAddress(requestHeaders), 30, 15);
  const emailAllowed = await isUnderLimit("link-email:" + email, 5, 15);
  if (!ipAllowed || !emailAllowed) {
    return { error: "Too many tries. Wait 15 minutes, then ask for a new link." };
  }

  // after() runs this code once the answer has been sent. The answer is then
  // the same, and just as fast, for every address. So nobody can use this page
  // to find out who has an account.
  after(async () => {
    try {
      await setUpOwnerCompany(email); // does nothing for everyone except the site owner
      if (await canGetSignInLink(email)) {
        await auth.api.signInMagicLink({ body: { email: email }, headers: requestHeaders });
      }
    } catch (error) {
      console.error("Couldn't send a sign-in link", error);
    }
  });

  return {
    success: `If ${email} has been invited, a sign-in link is on its way. It works once, for 15 minutes.`,
  };
}

// Step 2 of signing in: the person opened the link and pressed the button.
export async function confirmSignInLink(form: FormData) {
  const token = String(form.get("token") ?? "");
  let linkWorked = true;

  try {
    await auth.api.magicLinkVerify({ query: { token: token }, headers: await headers() });
  } catch (error) {
    // Better Auth throws this kind of error for a used, old or refused link.
    // Any other error is a real bug, so let it through.
    if (!isAPIError(error)) {
      throw error;
    }
    linkWorked = false;
  }

  if (linkWorked) {
    redirect("/home");
  } else {
    redirect("/sign-in?problem=link");
  }
}

// Saves the name of someone who has just accepted an invite.
export async function saveName(form: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  const result = z.string().trim().min(1).max(80).safeParse(form.get("name"));
  if (!result.success) {
    redirect("/your-name");
  }
  await db.update(schema.users).set({ name: result.data }).where(eq(schema.users.id, user.userId));
  redirect("/home");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}

// Opens the demo as one of the sample people, or switches to another of them.
export async function openDemo(form: FormData) {
  const role = form.get("role");
  if (!isRole(role)) {
    redirect("/");
  }

  const user = await getCurrentUser();
  if (user && !user.isDemo) {
    redirect("/home"); // don't replace a real sign-in with the demo
  }

  const requestHeaders = await headers();
  let organizationId: string;
  if (user) {
    // Already in the demo, so stay in the same sample company.
    organizationId = user.organizationId;
  } else {
    const allowed = await isUnderLimit("demo:" + getIpAddress(requestHeaders), 20, 60);
    if (!allowed) {
      redirect("/sign-in?problem=demo-limit");
    }
    organizationId = await createDemoCompany();
  }

  const userId = await findDemoUserId(organizationId, role);
  if (!userId) {
    redirect("/no-access?reason=off");
  }
  const result = await auth.api.signInDemo({ body: { userId: userId }, headers: requestHeaders });
  if (!result.ok) {
    // Someone playing the admin can turn off the other sample people.
    redirect("/no-access?reason=off");
  }
  redirect("/home");
}
