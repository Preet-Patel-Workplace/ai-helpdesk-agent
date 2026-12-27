import type { Metadata } from "next";
import { FixRulesList } from "@/components/admin/fix-rules-list";
import { requireRole } from "@/lib/current-user";
import { getAllFixModes } from "@/lib/fixes/fix-rules";

export const metadata: Metadata = { title: "Fix rules" };

export default async function FixRulesPage() {
  const admin = await requireRole("admin");
  const rules = await getAllFixModes(admin.organizationId);

  return (
    <section className="card flex flex-col gap-4">
      <div>
        <h2 className="text-[22px]">What the agent may do</h2>
        <p className="mt-1.5 max-w-[70ch] text-muted">
          A change works right away. Some requests always need approval, whatever you choose here: a fix for another
          person, for an admin, or for an account with unusual tries to sign in.
        </p>
        {!admin.isDemo && (
          <p className="mt-1.5 max-w-[70ch] text-muted">
            Your company has no connected accounts yet, so these fixes don&apos;t run.
          </p>
        )}
      </div>
      <FixRulesList rules={rules} />
    </section>
  );
}
