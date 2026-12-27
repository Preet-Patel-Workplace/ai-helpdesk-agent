export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="flex items-center gap-3 font-display text-[22px] font-bold">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="flex-none">
        <rect width="32" height="32" rx="10" className="fill-lime" />
        <g className="stroke-panel" strokeWidth="3" strokeLinecap="round">
          <path d="M4 16h7M21 16h7M21 10v12" />
          <path d="M17 13.5h3M17 18.5h3" strokeWidth="2" strokeLinecap="butt" />
        </g>
        <rect x="10" y="10" width="7" height="12" rx="2.5" className="fill-panel" />
      </svg>
      <span>Helpdesk</span>
    </span>
  );
}
