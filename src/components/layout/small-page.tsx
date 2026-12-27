import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";

// One card on a dark page. Used for signing in and for error pages.
export function SmallPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center gap-8 bg-panel px-4 py-8 md:py-16">
      <Link href="/" className="rounded-lg text-white">
        <Logo />
      </Link>
      <div className="card flex w-full max-w-[460px] border border-panel-raised flex-col gap-5">
        <h1 className="text-[30px] leading-[1.1]">{title}</h1>
        {children}
      </div>
    </main>
  );
}
