// Sends the two emails the app needs: a sign-in link and an invite.

import { mkdir, writeFile } from "node:fs/promises";

type Email = {
  to: string;
  subject: string;
  message: string;
  buttonText: string;
  link: string;
  note: string;
};

export async function sendSignInEmail(to: string, link: string) {
  await sendEmail({
    to: to,
    subject: "Your Helpdesk sign-in link",
    message: "Use this link to sign in to Helpdesk.",
    buttonText: "Sign in",
    link: link,
    note: "The link works once, for 15 minutes. If you didn't ask for it, you can ignore this email.",
  });
}

export async function sendInviteEmail(to: string, companyName: string, link: string) {
  await sendEmail({
    to: to,
    subject: "Join " + companyName + " on Helpdesk",
    message: `You have been invited to use the IT helpdesk for ${companyName}. Sign in with this email address to join.`,
    buttonText: "Accept the invite",
    link: link,
    note: "The invite lasts 7 days. There is no password to create.",
  });
}

// Checks that we have some way to deliver an email.
export function isEmailSetUp(): boolean {
  if (process.env.EMAIL_OUTBOX_DIR) {
    return true;
  }
  // Resend needs both the key and the address that the emails come from.
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
    return true;
  }
  // While developing, emails are printed in the terminal instead.
  return process.env.NODE_ENV !== "production";
}

async function sendEmail(email: Email) {
  // 1. Automatic tests save the email as a file, so the test can read the link.
  const outboxFolder = process.env.EMAIL_OUTBOX_DIR;
  if (outboxFolder) {
    await mkdir(outboxFolder, { recursive: true });
    const fileName = `${Date.now()}-${crypto.randomUUID()}.json`;
    await writeFile(`${outboxFolder}/${fileName}`, JSON.stringify(email));
    return;
  }

  // 2. With no email key, print the email in the terminal (development only).
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Set RESEND_API_KEY to send email.");
    }
    console.log(`\nEmail to ${email.to}\n${email.subject}\n${email.message}\n${email.link}\n`);
    return;
  }

  // 3. Send a real email with Resend.
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: email.to,
      subject: email.subject,
      text: `${email.message}\n\n${email.buttonText}: ${email.link}\n\n${email.note}`,
      html: makeHtml(email),
    }),
    signal: AbortSignal.timeout(10000), // give up after 10 seconds
  });
  if (!response.ok) {
    throw new Error(`Resend answered ${response.status}: ${await response.text()}`);
  }
}

// Emails need their styles written inside the tags, because many email apps
// remove <style> blocks.
function makeHtml(email: Email): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#EDF3EF;padding:32px 16px;font-family:sans-serif;color:#0C2420">
    <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:24px;padding:32px">
      <p style="font-size:20px;font-weight:700">Helpdesk</p>
      <p>${escapeHtml(email.message)}</p>
      <p style="margin:24px 0">
        <a href="${escapeHtml(email.link)}" style="display:inline-block;background:#C6F24E;color:#0B2B26;font-weight:600;text-decoration:none;padding:14px 24px;border-radius:999px">${escapeHtml(email.buttonText)}</a>
      </p>
      <p style="color:#4C625C;font-size:14px">${escapeHtml(email.note)}</p>
    </div>
  </body>
</html>`;
}

// A company name could contain characters like < or &, which would break the HTML.
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
