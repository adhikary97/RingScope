interface Props {
  label: string;
  value: number | null;
  color: string;
  approx?: boolean;
}

export default function RingGauge({ label, value, color, approx }: Props) {
  const R = 34;
  const C = 2 * Math.PI * R;
  const v = value ?? 0;
  const pct = Math.max(0, Math.min(100, v)) / 100;
  return (
    <div className="rounded-[20px] border border-line bg-card px-2 pb-3 pt-3.5 text-center">
      <svg width="92" height="92" viewBox="0 0 92 92" className="mx-auto block">
        <circle cx="46" cy="46" r={R} fill="none" stroke="#222a3a" strokeWidth="8" />
        <circle
          cx="46"
          cy="46"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - pct)}
          transform="rotate(-90 46 46)"
          style={{ transition: "stroke-dashoffset .7s cubic-bezier(.3,.8,.3,1)" }}
        />
      </svg>
      <div className="tnum -mt-[46px] mb-[22px] text-[27px] font-extrabold">
        {value ?? "—"}
      </div>
      <div className="text-[12.5px] font-semibold tracking-wide text-mut">{label}</div>
      <div className="mt-0.5 text-[10px] text-faint">{approx ? "≈ Näherung" : " "}</div>
    </div>
  );
}
