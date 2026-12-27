import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { LocalTime } from "@/components/ui/local-time";
import { db, schema } from "@/db";
import { requireRole } from "@/lib/current-user";

export const metadata: Metadata = { title: "Activity log" };

const MAX_ROWS = 100;

export default async function ActivityLogPage() {
  const admin = await requireRole("admin");
  const events = await db
    .select()
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.organizationId, admin.organizationId))
    .orderBy(desc(schema.auditEvents.id)) // newest first
    .limit(MAX_ROWS);

  return (
    <section className="card flex flex-col gap-4">
      <div>
        <h2 className="text-[22px]">Activity log</h2>
        <p className="mt-1.5 text-muted">
          The latest {MAX_ROWS} changes. Nobody can edit or delete entries here, including admins.
        </p>
      </div>
      <ol>
        {events.map((event) => (
          <li key={event.id} className="flex flex-wrap gap-x-5 gap-y-0.5 border-t border-line py-3">
            <span className="w-[190px] flex-none font-mono text-sm leading-6 text-muted">
              <LocalTime date={event.createdAt.toISOString()} />
            </span>
            <div className="min-w-0 flex-[1_1_240px] [overflow-wrap:anywhere]">
              <div>{event.summary}</div>
              <div className="text-[15px] text-muted">{event.actorName}</div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
