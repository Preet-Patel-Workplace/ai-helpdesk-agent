"use client"; // needed for usePathname

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin/people", label: "People" },
  { href: "/admin/rules", label: "Fix rules" },
  { href: "/admin/sign-in", label: "Sign-in" },
  { href: "/admin/spending", label: "Spending" },
  { href: "/admin/log", label: "Activity log" },
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin panel" className="flex flex-wrap gap-2">
      {TABS.map((tab) => {
        const isCurrent = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isCurrent ? "page" : undefined}
            className={`flex min-h-[46px] items-center rounded-full border-2 px-5 text-[15px] font-semibold ${
              isCurrent ? "border-panel bg-lime text-panel" : "border-line bg-surface"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
