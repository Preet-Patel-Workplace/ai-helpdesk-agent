import type { Metadata } from "next";
import { removeKeyAction } from "@/actions/key-actions";
import { KeyForm } from "@/components/connect/key-form";
import { Page } from "@/components/layout/page";
import { SubmitButton } from "@/components/ui/button";
import { LocalTime } from "@/components/ui/local-time";
import { getKeys, KEY_DAYS } from "@/lib/access-keys";
import { requireRole } from "@/lib/current-user";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = { title: "AI apps" };

export default async function ConnectPage() {
  const user = await requireRole("employee");
  const keys = await getKeys(user.userId);
  const address = getSiteUrl() + "/api/mcp";
  const now = new Date();

  return (
    <Page title="AI apps" description="Let an AI app like Claude Code use the helpdesk for you.">
      <section className="card flex flex-col gap-5">
        <div>
          <h2 className="text-[22px]">Connect an app</h2>
          <p className="mt-1.5 max-w-[70ch] text-muted">
            The app needs a key, so that the helpdesk knows it works for you. A key stops working after {KEY_DAYS} days.
            {user.isDemo && " In the demo it stops after one day, when the sample company is deleted."}
          </p>
        </div>
        <KeyForm address={address} />
        <p className="max-w-[70ch] text-[15px] text-muted [overflow-wrap:anywhere]">
          For other apps that support MCP, use the address <span className="font-mono text-ink">{address}</span> and send
          the header <span className="font-mono text-ink">Authorization: Bearer</span> followed by your key.
        </p>
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="text-[22px]">Your keys</h2>
        {keys.length === 0 && <p className="text-muted">You have no keys yet.</p>}
        <ul>
          {keys.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-t border-line py-3.5 first:border-t-0"
            >
              <div className="min-w-0 flex-[1_1_240px] [overflow-wrap:anywhere]">
                <div className="font-semibold">{key.name}</div>
                <div className="text-[15px] text-muted">
                  {key.lastUsedAt ? (
                    <>
                      Last used <LocalTime date={key.lastUsedAt.toISOString()} />
                    </>
                  ) : (
                    "Not used yet"
                  )}
                  {key.expiresAt < now ? " · Expired " : " · Works until "}
                  <LocalTime date={key.expiresAt.toISOString()} />
                </div>
              </div>
              <form action={removeKeyAction.bind(null, key.id)} aria-label={"Remove the key: " + key.name}>
                <SubmitButton className="min-h-[46px] rounded-full border-2 border-field px-4 text-[15px] font-semibold disabled:opacity-60">
                  Remove
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="text-[22px]">What an app can do</h2>
        <ul className="max-w-[70ch] list-disc space-y-1.5 pl-5">
          <li>Search the guides, open a ticket and check your own tickets.</li>
          <li>Ask for the four fixes. The same rules count as when you ask here yourself.</li>
          <li>It can never approve a request. IT staff do that on this website.</li>
          <li>It never sees the code for a password reset. You type that code here.</li>
        </ul>
      </section>
    </Page>
  );
}
