"use server";

// The buttons on Admin panel > People. Every function checks the role first,
// because an action can be called without opening the page.

import { revalidatePath } from "next/cache";
import * as z from "zod";
import type { FormResult } from "@/components/ui/form-message";
import { requireRole } from "@/lib/current-user";
import { sendInviteEmail } from "@/lib/email";
import { cancelInvite, changeRole, invitePerson, PeopleError, turnAccessOff, turnAccessOn } from "@/lib/people";
import { isUnderLimit } from "@/lib/rate-limit";
import { isRole } from "@/lib/roles";
import { getSiteUrl } from "@/lib/site-url";

// Turns a mistake the admin can fix into a message for the page.
// Any other error is a real bug, so it is thrown again.
function getErrorResult(error: unknown): FormResult {
  if (error instanceof PeopleError) {
    return { error: error.message };
  }
  throw error;
}

export async function invitePersonAction(previous: FormResult, form: FormData): Promise<FormResult> {
  const admin = await requireRole("admin");

  const emailResult = z.email().max(254).toLowerCase().safeParse(form.get("email"));
  const role = form.get("role");
  if (!emailResult.success) {
    return { error: "Enter a full email address, like name@company.com." };
  }
  if (!isRole(role)) {
    return { error: "Choose a role." };
  }
  const email = emailResult.data;

  const allowed = await isUnderLimit("invite:" + admin.organizationId, 50, 24 * 60);
  if (!allowed) {
    return { error: "You have sent 50 invites today. Try again tomorrow." };
  }

  try {
    await invitePerson(admin, email, role);
  } catch (error) {
    return getErrorResult(error);
  }
  revalidatePath("/admin/people");

  // Demo visitors must not be able to send email to strangers.
  if (admin.isDemo) {
    return { success: `${email} was added to this demo. No email was sent.` };
  }

  try {
    const link = `${getSiteUrl()}/sign-in?email=${encodeURIComponent(email)}`;
    await sendInviteEmail(email, admin.organizationName, link);
  } catch (error) {
    console.error("Couldn't send an invite", error);
    return { error: `The email to ${email} couldn't be sent. Cancel the invite, then try again.` };
  }
  return { success: `Invite sent to ${email}.` };
}

export async function changeRoleAction(membershipId: string, newRole: string): Promise<FormResult> {
  const admin = await requireRole("admin");
  if (!isRole(newRole)) {
    return { error: "Choose a role." };
  }
  try {
    await changeRole(admin, membershipId, newRole);
  } catch (error) {
    return getErrorResult(error);
  }
  revalidatePath("/admin/people");
  return { success: "Role saved." };
}

export async function turnAccessOffAction(membershipId: string): Promise<FormResult> {
  const admin = await requireRole("admin");
  try {
    await turnAccessOff(admin, membershipId);
  } catch (error) {
    return getErrorResult(error);
  }
  revalidatePath("/admin/people");
  return { success: "Access turned off. They have been signed out everywhere." };
}

export async function turnAccessOnAction(membershipId: string): Promise<FormResult> {
  const admin = await requireRole("admin");
  try {
    await turnAccessOn(admin, membershipId);
  } catch (error) {
    return getErrorResult(error);
  }
  revalidatePath("/admin/people");
  return { success: "Access turned on." };
}

export async function cancelInviteAction(membershipId: string): Promise<FormResult> {
  const admin = await requireRole("admin");
  try {
    await cancelInvite(admin, membershipId);
  } catch (error) {
    return getErrorResult(error);
  }
  revalidatePath("/admin/people");
  return { success: "Invite cancelled." };
}
