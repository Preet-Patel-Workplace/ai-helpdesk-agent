import type { ReactNode } from "react";

// Shown when a page has nothing on it yet. The picture is an unplugged cable.
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col items-start gap-4">
      <svg viewBox="0 0 260 72" aria-hidden="true" className="w-full max-w-[260px]">
        <path d="M4 52C40 60 48 24 84 36" fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-cable" />
        <rect x="84" y="20" width="36" height="32" rx="9" className="fill-cable" />
        <path d="M120 30h16M120 42h16" strokeWidth="5" className="stroke-field" />
        <path d="M146 36h22" strokeWidth="4" strokeDasharray="1 9" strokeLinecap="round" className="stroke-amber" />
        <rect x="178" y="16" width="44" height="40" rx="11" className="fill-line" />
        <circle cx="200" cy="36" r="5" className="fill-field" />
        <path d="M222 36h34" strokeWidth="8" strokeLinecap="round" className="stroke-line" />
      </svg>
      <div>
        <h2 className="text-[22px] leading-tight">{title}</h2>
        <p className="mt-1.5 max-w-[60ch] text-muted">{children}</p>
      </div>
    </section>
  );
}
