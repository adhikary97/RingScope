import { minOf, maxOf } from '../util';

interface Props {
  data: number[];
  color: string;
  height?: number;
}

export default function Sparkline({ data, color, height = 52 }: Props) {
  if (!data || data.length < 2) return <div style={{ height }} />;
  const mn = minOf(data);
  const mx = maxOf(data);
  const rng = mx - mn || 1;
  const x = (i: number) => (i / (data.length - 1)) * 100;
  const y = (v: number) => 48 - ((v - mn) / rng) * 40 - 4;
  const pts = data.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const area = `0,52 ${pts} 100,52`;
  const gid = `g${color.replace(/[^a-z0-9]/gi, "")}`;
  const last = data.length - 1;
  return (
    <svg viewBox="0 0 100 52" preserveAspectRatio="none" style={{ width: "100%", height }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${gid})`} />
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={x(last)} cy={y(data[last])} r="3.4" fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
