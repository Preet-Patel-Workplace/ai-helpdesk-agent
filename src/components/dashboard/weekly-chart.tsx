"use client";

import { useState } from "react";
import type { Week } from "@/lib/dashboard";

const CHART_HEIGHT = 180; // of the tallest column, in pixels

// Two-colour columns, one for each week. Pointing at a column, or reaching it with
// the Tab key, shows its numbers above the chart.
export function WeeklyChart({ weeks }: { weeks: Week[] }) {
  const [selected, setSelected] = useState(weeks.length - 1); // starts at this week

  const highest = Math.max(1, ...weeks.map((week) => week.byAgent + week.byStaff));
  const getHeight = (count: number) => (count / highest) * CHART_HEIGHT;
  const week = weeks[selected];

  return (
    <div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-chart-staff" />
          IT staff helped
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-chart-agent" />
          Solved by the agent
        </li>
      </ul>
      <p role="status" className="mt-2 mb-3 text-[15px] font-semibold">
        Week of {week.start}: {week.byAgent} by the agent, {week.byStaff} with IT staff
      </p>
      <div className="flex gap-1">
        {weeks.map((one, i) => (
          <button
            key={one.start}
            type="button"
            aria-label={`Week of ${one.start}: ${one.byAgent} by the agent, ${one.byStaff} with IT staff`}
            aria-pressed={i === selected}
            onMouseEnter={() => setSelected(i)}
            onFocus={() => setSelected(i)}
            onClick={() => setSelected(i)}
            className={`flex min-w-0 flex-1 flex-col items-center justify-end gap-0.5 rounded-[12px] pt-2 ${
              i === selected ? "bg-page" : ""
            }`}
          >
            {one.byStaff > 0 && (
              <span
                className="w-6 max-w-[80%] rounded-t-[4px] bg-chart-staff"
                style={{ height: getHeight(one.byStaff) }}
              />
            )}
            {one.byAgent > 0 && (
              <span
                className={`w-6 max-w-[80%] bg-chart-agent ${one.byStaff === 0 ? "rounded-t-[4px]" : ""}`}
                style={{ height: getHeight(one.byAgent) }}
              />
            )}
            <span className="flex min-h-[42px] w-full items-start justify-center border-t border-line pt-1.5 text-center text-[13px] leading-tight text-muted">
              {one.start}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
