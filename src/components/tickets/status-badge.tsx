import { type Status, STATUS_LABELS } from "@/lib/ticket-options";

const COLORS: Record<Status, string> = {
  checking: "bg-line text-ink",
  needs_reply: "bg-waiting text-waiting-ink",
  answered: "bg-ready text-ready-ink",
  waiting_approval: "bg-waiting text-waiting-ink",
  fixed: "bg-ready text-ready-ink",
  with_staff: "bg-waiting text-waiting-ink",
  solved: "bg-lime text-panel",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`flex-none rounded-full px-3.5 py-1 text-sm font-semibold ${COLORS[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
