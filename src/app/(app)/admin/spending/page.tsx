import type { Metadata } from "next";
import { LimitForm } from "@/components/admin/limit-form";
import { isClaudeSetUp } from "@/lib/agent/claude";
import { requireRole } from "@/lib/current-user";
import { formatCost } from "@/lib/format";
import { getSpending, MICROS_PER_DOLLAR } from "@/lib/spending";

export const metadata: Metadata = { title: "Spending" };

export default async function SpendingPage() {
  const admin = await requireRole("admin");
  const { spentMicros, limitDollars } = await getSpending(admin.organizationId);

  const limitMicros = limitDollars * MICROS_PER_DOLLAR;
  const isReached = spentMicros >= limitMicros;
  const percent = isReached ? 100 : (spentMicros / limitMicros) * 100;

  return (
    <section className="card flex flex-col gap-5">
      <h2 className="text-[22px]">Monthly AI spending</h2>
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <span className="font-display text-[56px] leading-none font-bold tracking-[-0.03em]">
          {formatCost(spentMicros)}
        </span>
        <span className="text-muted">
          used of ${limitDollars} this month{admin.isDemo && ", with sample data"}
        </span>
      </div>
      <div className="h-3.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full ${isReached ? "bg-chart-staff" : "bg-chart-agent"}`} style={{ width: percent + "%" }} />
      </div>
      {isReached && (
        <p className="rounded-[14px] bg-waiting px-4 py-3 font-medium text-waiting-ink">
          The limit is reached, so the agent works without AI until next month or until you raise it.
        </p>
      )}
      {!isClaudeSetUp() && (
        <p className="rounded-[14px] bg-page px-4 py-3">
          The AI isn&apos;t connected yet, so new tickets cost nothing.
        </p>
      )}
      <LimitForm limitDollars={limitDollars} />
      <p className="max-w-[70ch] text-muted">
        At the limit, the agent stops using AI. It still shows the guide that fits best, and passes everything else to
        IT staff. The month starts again on the first day, in UTC time.
      </p>
    </section>
  );
}
