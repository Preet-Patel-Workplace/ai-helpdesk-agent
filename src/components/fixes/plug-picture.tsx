// The plug and socket. A gap means that a person still has to decide, and a
// joined plug means that the fix ran.

export function PlugPicture({ state }: { state: "waiting" | "joined" | "apart" }) {
  const plugColor = { waiting: "text-amber", joined: "text-cable", apart: "text-field" }[state];
  const plugX = { waiting: 22, joined: 36, apart: 6 }[state];
  const socketColor = state === "joined" ? "text-cable" : "text-line";

  return (
    <svg width="132" height="44" viewBox="0 0 132 44" aria-hidden="true" className="flex-none">
      <g className={plugColor}>
        <path d={`M0 22h${plugX + 4}`} stroke="currentColor" strokeWidth="7" />
        <rect x={plugX} y="10" width="24" height="24" rx="7" fill="currentColor" />
        <path d={`M${plugX + 24} 17h9M${plugX + 24} 27h9`} stroke="currentColor" strokeWidth="4" />
      </g>
      <g className={socketColor}>
        <rect x="66" y="7" width="26" height="30" rx="8" fill="currentColor" />
        <path d="M92 22h40" stroke="currentColor" strokeWidth="7" />
      </g>
    </svg>
  );
}
