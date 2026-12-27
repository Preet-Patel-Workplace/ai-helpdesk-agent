// The welcome page: what the app does, the demo buttons, and the sign-in link.

import Link from "next/link";
import { openDemo } from "@/actions/auth-actions";
import { Logo } from "@/components/layout/logo";
import { StepTrail } from "@/components/tickets/step-trail";
import { mainButton, panelButton, SubmitButton } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { getCurrentUser } from "@/lib/current-user";

type Fix = {
  icon: IconName;
  name: string;
  rule: string;
  needsApproval: boolean;
};

const FIXES: Fix[] = [
  { icon: "unlock", name: "Unlock an account", rule: "Runs by itself, for your own account", needsApproval: false },
  { icon: "printer", name: "Clear a print queue", rule: "Runs by itself, for your site", needsApproval: false },
  { icon: "key", name: "Reset a password", rule: "Runs after a second identity check", needsApproval: false },
  { icon: "addPerson", name: "Add someone to a group", rule: "Waits for IT staff to approve", needsApproval: true },
];

export default async function WelcomePage() {
  const user = await getCurrentUser();
  const showDemoButtons = !user || user.isDemo;

  return (
    <main>
      <div className="overflow-hidden bg-panel text-white">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 p-6">
          <Logo size={36} />
          <Link href={user ? "/home" : "/sign-in"} className={panelButton}>
            {user ? "Open Helpdesk" : "Sign in"}
          </Link>
        </div>
        <div className="mx-auto grid max-w-[1160px] items-center gap-12 px-6 pt-8 lg:grid-cols-[1.25fr_1fr] pb-7 md:pt-11">
          <div className="flex flex-col gap-[26px]">
            <p className="-mb-2 font-semibold text-lime">AI automation for the IT helpdesk</p>
            <h1 className="text-[clamp(42px,5.3vw,68px)] leading-[0.98] tracking-[-0.035em]">
              Say what broke. <span className="block text-lime">See it get fixed.</span>
            </h1>
            <p className="max-w-[30em] text-xl text-panel-muted">
              An IT helpdesk agent that answers from your own guides, runs safe fixes, and asks a person before
              anything risky.
            </p>
            {showDemoButtons && (
              <form action={openDemo} className="flex flex-wrap gap-3">
                <SubmitButton name="role" value="employee" className={mainButton}>
                  Try as an employee
                </SubmitButton>
                <SubmitButton name="role" value="it_staff" className={panelButton}>
                  Try as IT staff
                </SubmitButton>
                <SubmitButton name="role" value="admin" className={panelButton}>
                  Try as admin
                </SubmitButton>
              </form>
            )}
          </div>
          <section
            aria-label="Example ticket"
            className="card flex flex-col gap-[22px] border border-panel-raised text-ink"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-sm text-muted">HD-1042</span>
              <span className="rounded-full bg-waiting px-3.5 py-1 text-sm font-semibold text-waiting-ink">
                Waiting for approval
              </span>
            </div>
            <h2 className="text-[26px] leading-[1.15]">I need the Finance shared drive</h2>
            <StepTrail
              steps={[
                { state: "done", title: "Sorted as an access request", detail: "Normal priority, Accounts team" },
                { state: "done", title: "Checked the access guide", detail: "Finance drive needs approval" },
                { state: "waiting", title: "Asked IT staff", detail: "Nothing changes until someone approves" },
              ]}
            />
          </section>
        </div>
        <CableIllustration />
      </div>
      <section className="mx-auto flex max-w-[1160px] flex-col gap-8 px-6 pt-14 pb-16">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="text-[30px] leading-[1.1] md:text-4xl">Four fixes, each with its own rule</h2>
          <p className="text-muted">The demo uses a made-up company. No account needed.</p>
        </div>
        <ul className="grid gap-x-7 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {FIXES.map((fix) => (
            <li key={fix.name} className="flex flex-col gap-3">
              <span
                className={`flex size-14 items-center justify-center rounded-[18px] ${
                  fix.needsApproval ? "bg-waiting text-waiting-ink" : "bg-lime text-panel"
                }`}
              >
                <Icon name={fix.icon} size={28} />
              </span>
              <div>
                <h3 className="font-display text-xl font-bold">{fix.name}</h3>
                <p className="text-muted">{fix.rule}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

// The picture of a plug going into its socket.
function CableIllustration() {
  return (
    <svg
      viewBox="0 0 1280 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="block h-[150px] w-full md:h-[220px]"
    >
      <path
        d="M748 110C880 110 900 46 1040 60S1210 176 1420 120"
        fill="none"
        className="stroke-cable"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <g className="plug">
        <path
          d="M-140 150C90 170 150 40 300 52S480 196 392 200 330 110 548 110"
          fill="none"
          className="stroke-lime"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path d="M620 96h50M620 124h50" stroke="#A9C3BA" strokeWidth="9" />
        <rect x="540" y="97" width="26" height="26" rx="6" className="fill-lime" />
        <rect x="562" y="76" width="74" height="68" rx="18" fill="#F4F8F1" />
      </g>
      <rect x="652" y="66" width="96" height="88" rx="22" fill="#F4F8F1" />
      <circle cx="706" cy="110" r="11" className="fill-lime stroke-cable" strokeWidth="5" />
      <path
        d="M644 48V22M618 54l-14-20M670 54l14-20"
        className="spark stroke-amber"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
