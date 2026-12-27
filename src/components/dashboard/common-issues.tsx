import { CATEGORY_LABELS, type Category } from "@/lib/ticket-options";

// A list with a bar for each category. The first one is the most common, so its
// bar has the full width.
export function CommonIssues({ issues }: { issues: { category: Category; count: number }[] }) {
  const highest = issues.length > 0 ? issues[0].count : 1;
  return (
    <ul className="flex flex-col gap-4">
      {issues.map((issue) => (
        <li key={issue.category}>
          <div className="flex justify-between gap-3">
            <span>{CATEGORY_LABELS[issue.category]}</span>
            <span className="font-semibold tabular-nums">{issue.count}</span>
          </div>
          <div
            className="mt-1.5 h-2.5 rounded-r-[4px] bg-chart-agent"
            style={{ width: `${(issue.count / highest) * 100}%` }}
          />
        </li>
      ))}
    </ul>
  );
}
