"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { MenuItem } from "@/lib/roles";
import { AccountButtons } from "./account-buttons";

const ITEMS_IN_BAR = 3;

type PhoneMenuProps = {
  items: MenuItem[];
  name: string;
  roleLabel: string;
  isDemo: boolean;
};

// The bar at the bottom of the screen on phones. The first three pages are in
// the bar, and the "More" button opens a list with everything else.
export function PhoneMenu({ items, name, roleLabel, isDemo }: PhoneMenuProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  const barItems = items.slice(0, ITEMS_IN_BAR);
  const moreItems = items.slice(ITEMS_IN_BAR);
  const isInMore = moreItems.some((item) => pathname.startsWith(item.href));

  const tabStyle =
    "flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[13px]";
  const currentStyle = "bg-lime font-semibold text-panel";
  const otherStyle = "font-medium text-panel-muted";

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 bg-panel text-white md:hidden"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setIsOpen(false);
        }
      }}
    >
      {isOpen && (
        <div id="more-menu" className="panel-scroll max-h-[70dvh] overflow-y-auto border-b border-panel-raised px-4 py-4">
          <p className="px-3.5 pb-2 text-sm text-panel-muted">
            {name}, {roleLabel}
          </p>
          {moreItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setIsOpen(false)}
              aria-current={pathname.startsWith(item.href) ? "page" : undefined}
              className={`flex min-h-[46px] items-center gap-3 rounded-[14px] px-3.5 text-[15px] ${
                pathname.startsWith(item.href) ? currentStyle : otherStyle
              }`}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          ))}
          <div className="mt-2">
            <AccountButtons isDemo={isDemo} />
          </div>
        </div>
      )}

      {/* The extra space at the bottom keeps the bar above the iPhone's home line. */}
      <div className="flex gap-1 px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        {barItems.map((item) => {
          const isCurrent = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setIsOpen(false)}
              aria-current={isCurrent ? "page" : undefined}
              className={`${tabStyle} ${isCurrent ? currentStyle : otherStyle}`}
            >
              <Icon name={item.icon} />
              {item.shortLabel}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          aria-controls="more-menu"
          className={`${tabStyle} ${isInMore ? currentStyle : otherStyle}`}
        >
          <Icon name="more" />
          More
        </button>
      </div>
    </nav>
  );
}
