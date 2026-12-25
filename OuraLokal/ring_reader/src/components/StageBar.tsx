interface Props {
  stages: { deep: number; rem: number; light: number; awake: number };
}

const ORDER: [keyof Props["stages"], string, string][] = [
  ["awake", "#2a3550", "Wach"],
  ["light", "#4aa8ff", "Leicht"],
  ["rem", "#7c5cff", "REM"],
  ["deep", "#22406e", "Tief"],
];

export default function StageBar({ stages }: Props) {
  const sum = Object.values(stages).reduce((a, b) => a + b, 0);

  if (!sum) {
    return (
      <div className="my-1.5 mb-3.5 rounded-lg border border-line bg-[#0d1119] px-3 py-2 text-[11.5px] leading-snug text-faint">
        Schlafphasen (Tief/REM/Leicht) — verfügbar nach der On-Device-Schlafanalyse.
      </div>
    );
  }
  const total = sum;
  return (
    <>
      <div className="my-1.5 mb-3.5 flex h-3.5 overflow-hidden rounded-lg bg-[#0d1119]">
        {ORDER.map(([k, c]) => (
          <span key={k} style={{ background: c, width: `${((stages[k] || 0) / total) * 100}%` }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-3 text-[12px] text-mut">
        {ORDER.map(([k, c, label]) => (
          <span key={k} className="flex items-center gap-1.5">
            <i className="inline-block h-[9px] w-[9px] rounded-[3px]" style={{ background: c }} />
            {label}
          </span>
        ))}
      </div>
    </>
  );
}
