"use client"; // needed for usePathname

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import type { MenuItem } from "@/lib/roles";
import { AccountButtons } from "./account-buttons";
import { Logo } from "./logo";

type SideMenuProps = {
  items: MenuItem[];
  name: string;
  roleLabel: string; // for example "Employee, Finance"
  isDemo: boolean;
};

function getInitials(name: string): string {
  const words = name.split(" ");
  return words.map((word) => word[0]).slice(0, 2).join("").toUpperCase();
}

// The dark green menu on the left. Phones use PhoneMenu instead.
export function SideMenu({ items, name, roleLabel, isDemo }: SideMenuProps) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-dvh w-[236px] flex-none flex-col gap-6 panel-scroll overflow-y-auto bg-panel px-4 py-6 text-white md:flex short:gap-3 short:py-4">
      <div className="px-2">
        <Logo />
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1.5 short:gap-0.5">
        {items.map((item) => {
          const isCurrent = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              className={`flex min-h-[46px] items-center gap-3 rounded-[14px] px-3.5 text-[15px] short:min-h-[36px] ${
                isCurrent ? "bg-lime font-semibold text-panel" : "font-medium text-panel-muted hover:text-white"
              }`}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-4 short:gap-2">
        <AccountButtons isDemo={isDemo} />
        <div className="flex items-center gap-3 px-2 text-sm">
          <span
            aria-hidden="true"
            className="flex size-10 flex-none items-center justify-center rounded-full bg-panel-raised font-semibold"
          >
            {getInitials(name)}
          </span>
          <div className="min-w-0">
            <div className="font-semibold break-words">{name}</div>
            <div className="text-panel-muted">{roleLabel}</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
