// The logo: a plug that is also a chat bubble with two eyes. The same drawing is
// the browser icon in src/app/icon.svg, so change both together.
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="flex items-center gap-3 font-display text-[22px] font-bold">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="flex-none">
        <rect width="32" height="32" rx="9" className="fill-lime" />
        <g className="fill-panel">
          <rect x="9.25" y="4" width="3.5" height="8" rx="1.75" />
          <rect x="19.25" y="4" width="3.5" height="8" rx="1.75" />
          <path d="M11 9.5h10a5.5 5.5 0 0 1 5.5 5.5v3.5a5.5 5.5 0 0 1-5.5 5.5h-3.2l-4.5 4.1a.8.8 0 0 1-1.3-.6V24h-1a5.5 5.5 0 0 1-5.5-5.5V15A5.5 5.5 0 0 1 11 9.5z" />
        </g>
        <g className="fill-lime">
          <rect x="10.5" y="14" width="3.4" height="5.4" rx="1.7" />
          <rect x="18.1" y="14" width="3.4" height="5.4" rx="1.7" />
        </g>
      </svg>
      <span>Helpdesk</span>
    </span>
  );
}
