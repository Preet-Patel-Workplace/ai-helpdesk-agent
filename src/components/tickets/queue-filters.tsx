"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Dropdown, type DropdownOption } from "@/components/ui/dropdown";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUSES,
  TEAMS,
} from "@/lib/ticket-options";

const STATUS_OPTIONS: DropdownOption[] = [
  { value: "open", label: "Open tickets" },
  { value: "all", label: "All tickets" },
  ...STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
];
const TEAM_OPTIONS: DropdownOption[] = [
  { value: "", label: "All teams" },
  ...TEAMS.map((team) => ({ value: team, label: team })),
];
const PRIORITY_OPTIONS: DropdownOption[] = [
  { value: "", label: "All priorities" },
  ...PRIORITIES.map((priority) => ({ value: priority, label: PRIORITY_LABELS[priority] })),
];
const CATEGORY_OPTIONS: DropdownOption[] = [
  { value: "", label: "All categories" },
  ...CATEGORIES.map((category) => ({ value: category, label: CATEGORY_LABELS[category] })),
];

const FILTERS = [
  { name: "status", label: "Status", options: STATUS_OPTIONS },
  { name: "team", label: "Team", options: TEAM_OPTIONS },
  { name: "priority", label: "Priority", options: PRIORITY_OPTIONS },
  { name: "category", label: "Category", options: CATEGORY_OPTIONS },
] as const;

export type FilterValues = Record<(typeof FILTERS)[number]["name"], string>;

// The dropdowns above the queue. The choices are kept in the address, like
// /queue?team=Desktop, so a filtered list can be bookmarked or shared.
export function QueueFilters({ values }: { values: FilterValues }) {
  const router = useRouter();
  const [isLoading, startLoading] = useTransition();

  function handleChange(name: string, value: string) {
    const newValues = { ...values, [name]: value };
    const address = new URLSearchParams();
    for (const [key, chosen] of Object.entries(newValues)) {
      if (chosen !== "") {
        address.set(key, chosen);
      }
    }
    startLoading(() => router.replace("/queue?" + address.toString()));
  }

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy={isLoading}>
      {FILTERS.map((filter) => (
        <div key={filter.name} className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={"filter-" + filter.name} className="text-[15px] font-semibold">
            {filter.label}
          </label>
          <Dropdown
            id={"filter-" + filter.name}
            options={filter.options}
            value={values[filter.name]}
            onChange={(value) => handleChange(filter.name, value)}
          />
        </div>
      ))}
    </div>
  );
}
