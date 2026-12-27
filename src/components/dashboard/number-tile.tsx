// One big number with a label above it and a short note below it.

type NumberTileProps = { label: string; value: string; note: string };

export function NumberTile({ label, value, note }: NumberTileProps) {
  return (
    <div className="flex-[1_1_130px]">
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd>
        <div className="font-display text-[34px] leading-[1.2] font-bold tracking-[-0.02em]">{value}</div>
        <div className="text-sm text-muted">{note}</div>
      </dd>
    </div>
  );
}
