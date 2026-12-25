
import { useMemo, type ReactNode } from "react";
import type { RingData, DayHead } from "./types";
import { minOf, maxOf } from "./util";

export function status(score: number | null | undefined): { word: string; color: string } {
  if (score == null) return { word: "—", color: "var(--color-faint)" };
  if (score >= 85) return { word: "Optimal", color: "#22c58b" };
  if (score >= 70) return { word: "Gut", color: "#4aa8ff" };
  if (score >= 60) return { word: "Mäßig", color: "#ffb020" };
  return { word: "Achtung", color: "#ff6b6b" };
}

export const scoreColor = {
  readiness: "var(--color-readiness)",
  sleep: "var(--color-sleep)",
  activity: "var(--color-activity)",
} as const;

export function BigDial({ value, color, sub, exact }: {
  value: number | null; color: string; sub?: string; exact?: boolean;
}) {
  const R = 74, C = 2 * Math.PI * R;
  const pct = Math.max(0, Math.min(100, value ?? 0)) / 100;
  const st = status(value);
  return (
    <div className="relative mx-auto grid place-items-center" style={{ width: 190, height: 190 }}>
      <svg width="190" height="190" viewBox="0 0 190 190" className="block">
        <circle cx="95" cy="95" r={R} fill="none" stroke="#222a3a" strokeWidth="11" />
        <circle
          cx="95" cy="95" r={R} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 95 95)"
          style={{ transition: "stroke-dashoffset .8s cubic-bezier(.3,.8,.3,1)" }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="tnum text-[52px] font-extrabold leading-none">{value ?? "—"}</div>
        <div className="mt-1 text-[15px] font-semibold" style={{ color: st.color }}>{st.word}</div>
        {}
        {exact && value != null && (
          <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-card2 px-2 py-0.5 text-[9.5px] font-medium text-sleep"
            title="Mit Ouras exakter Score-Formel berechnet">
            <i className="inline-block h-[5px] w-[5px] rounded-full" style={{ background: "currentColor" }} /> exakt · Ouras Formel
          </div>
        )}
        {sub && <div className="mt-0.5 text-[11px] text-faint">{sub}</div>}
      </div>
    </div>
  );
}

export function ScoreTile({ label, value, color, onClick, exact }: {
  label: string; value: number | null; color: string; onClick?: () => void; exact?: boolean;
}) {
  const R = 30, C = 2 * Math.PI * R;
  const pct = Math.max(0, Math.min(100, value ?? 0)) / 100;
  const st = status(value);
  return (
    <button
      onClick={onClick}
      className="rounded-[20px] border border-line bg-card px-1 pb-2.5 pt-3 text-center transition-colors hover:border-mut active:scale-[.98]"
    >
      <svg width="84" height="84" viewBox="0 0 84 84" className="mx-auto block">
        <circle cx="42" cy="42" r={R} fill="none" stroke="#222a3a" strokeWidth="7" />
        <circle cx="42" cy="42" r={R} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 42 42)"
          style={{ transition: "stroke-dashoffset .7s cubic-bezier(.3,.8,.3,1)" }} />
      </svg>
      <div className="tnum -mt-[54px] mb-[30px] text-[24px] font-extrabold">{value ?? "—"}</div>
      <div className="flex items-center justify-center gap-1 text-[12px] font-semibold text-tx">
        {label}
        {}
        {exact && value != null && (
          <i className="inline-block h-[5px] w-[5px] rounded-full bg-sleep" title="Ouras exakte Score-Formel" />
        )}
      </div>
      <div className="mt-0.5 text-[10.5px] font-medium" style={{ color: st.color }}>{st.word}</div>
    </button>
  );
}

export interface Contrib { label: string; pct: number | null; detail?: string }

export function ContributorRow({ c }: { c: Contrib }) {
  const st = status(c.pct);
  return (
    <div className="my-3">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[13.5px] text-tx">{c.label}</span>
        <span className="text-[12.5px] font-semibold" style={{ color: st.color }}>
          {c.detail ?? st.word}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-bg2">
        <span className="block h-full rounded-full"
          style={{ width: `${Math.max(3, Math.min(100, c.pct ?? 0))}%`, background: st.color,
            transition: "width .6s cubic-bezier(.3,.8,.3,1)" }} />
      </div>
    </div>
  );
}

export function DayChart({ data, color, unit, refLine, yMin, yMax, height = 150 }: {
  data: { m: number; v: number }[]; color: string; unit?: string;
  refLine?: number; yMin?: number; yMax?: number; height?: number;
}) {
  if (!data || data.length < 2) {
    return <div className="grid h-[120px] place-items-center text-[12px] text-faint">Keine Kurvendaten für diesen Tag.</div>;
  }
  const W = 320, H = height, padB = 18, padT = 8, padL = 4, padR = 4;
  const vs = data.map((d) => d.v);
  const mn = yMin ?? minOf(vs);
  const mx = yMax ?? maxOf(vs);
  const rng = mx - mn || 1;
  const X = (m: number) => padL + (m / 1440) * (W - padL - padR);
  const Y = (v: number) => padT + (1 - (v - mn) / rng) * (H - padT - padB);

  const GAP = 45;
  const segments: { m: number; v: number }[][] = [];
  let cur: { m: number; v: number }[] = [data[0]];
  for (let i = 1; i < data.length; i++) {
    if (data[i].m - data[i - 1].m > GAP) { segments.push(cur); cur = [data[i]]; }
    else cur.push(data[i]);
  }
  segments.push(cur);
  const gid = `dc${color.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.30" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {refLine != null && refLine >= mn && refLine <= mx && (
        <line x1={padL} y1={Y(refLine)} x2={W - padR} y2={Y(refLine)} stroke="#2a3348" strokeWidth="1" strokeDasharray="3 3" />
      )}
      {segments.map((seg, si) => {
        if (seg.length < 2) return null;
        const line = seg.map((d) => `${X(d.m).toFixed(1)},${Y(d.v).toFixed(1)}`).join(" ");
        const area = `${X(seg[0].m).toFixed(1)},${(H - padB)} ${line} ${X(seg[seg.length - 1].m).toFixed(1)},${(H - padB)}`;
        return (
          <g key={si}>
            <polygon points={area} fill={`url(#${gid})`} />
            <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
      {[0, 6, 12, 18, 24].map((h) => (
        <text key={h} x={X(h * 60)} y={H - 4} fill="#5f6980" fontSize="9" textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}>
          {h}:00
        </text>
      ))}
      <text x={W - padR} y={padT + 8} fill="#8b94a9" fontSize="10" textAnchor="end">{Math.round(mx)}{unit}</text>
      <text x={W - padR} y={H - padB - 2} fill="#8b94a9" fontSize="10" textAnchor="end">{Math.round(mn)}{unit}</text>
    </svg>
  );
}

function smoothDsaSeg(seg: { m: number; v: number }[], R = 3): { m: number; v: number }[] {
  return seg.map((p, i) => {
    let sw = 0, sv = 0;
    for (let k = -R; k <= R; k++) {
      const j = i + k; if (j < 0 || j >= seg.length) continue;
      const w = R + 1 - Math.abs(k); sw += w; sv += w * seg[j].v;
    }
    return { m: p.m, v: sv / sw };
  });
}

function splinePathD(P: { x: number; y: number }[]): string {
  if (P.length < 2) return "";
  let d = `M ${P[0].x.toFixed(1)} ${P[0].y.toFixed(1)}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] ?? P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] ?? P[i + 1];
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function StressCurve({ data, height = 150 }: {
  data: { m: number; v: number }[]; height?: number;
}) {
  if (!data || data.length < 2) {
    return <div className="grid h-[120px] place-items-center text-[12px] text-faint">Zu wenig Tages-HRV für eine Kurve.</div>;
  }
  const W = 320, H = height, padB = 18, padT = 10, padL = 4, padR = 4;
  const X = (m: number) => padL + (m / 1440) * (W - padL - padR);
  const Y = (v: number) => padT + (1 - (v + 1) / 2) * (H - padT - padB);
  const zeroY = Y(0);
  const GAP = 45;
  const segments: { m: number; v: number }[][] = [];
  let cur: { m: number; v: number }[] = [data[0]];
  for (let i = 1; i < data.length; i++) {
    if (data[i].m - data[i - 1].m > GAP) { segments.push(cur); cur = [data[i]]; }
    else cur.push(data[i]);
  }
  segments.push(cur);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      <defs>
        <linearGradient id="stressLn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-sleep)" />
          <stop offset="45%" stopColor="var(--color-sleep)" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#7f8aa3" />
          <stop offset="55%" stopColor="var(--color-coral)" stopOpacity="0.65" />
          <stop offset="100%" stopColor="var(--color-coral)" />
        </linearGradient>
      </defs>
      {}
      <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="#2a3348" strokeWidth="1" strokeDasharray="3 3" />
      <text x={padL} y={padT + 3} fill="var(--color-sleep)" fontSize="9" opacity="0.8">erholt</text>
      <text x={padL} y={H - padB - 2} fill="var(--color-coral)" fontSize="9" opacity="0.8">gestresst</text>
      {}
      {segments.slice(0, -1).map((seg, si) => {
        const a = seg[seg.length - 1], b = segments[si + 1][0];
        if (!a || !b) return null;
        return <line key={`g${si}`} x1={X(a.m)} y1={Y(a.v)} x2={X(b.m)} y2={Y(b.v)}
          stroke="#5f6980" strokeWidth="1.4" strokeDasharray="1.5 3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />;
      })}
      {segments.map((seg, si) => {
        if (seg.length < 2) return null;
        const sm = smoothDsaSeg(seg);
        const d = splinePathD(sm.map((p) => ({ x: X(p.m), y: Y(p.v) })));
        return (
          <path key={si} d={d} fill="none" stroke="url(#stressLn)" strokeWidth="2.5"
            strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        );
      })}
      {[0, 6, 12, 18, 24].map((h) => (
        <text key={h} x={X(h * 60)} y={H - 4} fill="#5f6980" fontSize="9" textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}>
          {h}:00
        </text>
      ))}
    </svg>
  );
}

const STAGE_LANE: Record<string, { lane: number; color: string; label: string }> = {
  "4": { lane: 0, color: "#6b7699", label: "Wach" },
  "3": { lane: 1, color: "#7c5cff", label: "REM" },
  "2": { lane: 2, color: "#4aa8ff", label: "Leicht" },
  "1": { lane: 3, color: "#22406e", label: "Tief" },
};

export function Hypnogram({ stages, hypnogram }: {
  stages: RingData["sleep"]["stages_h"]; hypnogram?: string | null;
}) {

  if (hypnogram && hypnogram.length > 10) {
    const W = 320, H = 122, padL = 2, padR = 2, padT = 10, padB = 18;
    const plotH = H - padT - padB, blockH = 15, rowStep = (plotH - blockH) / 3;
    const N = hypnogram.length, innerW = W - padL - padR;
    const X = (i: number) => padL + (i / N) * innerW;
    const rowTop = (l: number) => padT + l * rowStep;
    const rowMid = (l: number) => rowTop(l) + blockH / 2;
    const baseY = padT + plotH;

    const runs: { c: string; start: number; len: number }[] = [];
    for (let i = 0; i < N; i++) {
      const c = hypnogram[i];
      const last = runs[runs.length - 1];
      if (last && last.c === c) last.len++;
      else runs.push({ c, start: i, len: 1 });
    }

    const totalH = (N * 30) / 3600;
    const tickEveryH = totalH > 8 ? 2 : 1;
    const ticks: number[] = [];
    for (let h = tickEveryH; h < totalH; h += tickEveryH) ticks.push(h);
    const stageKeys = ["4", "3", "2", "1"] as const;
    return (
      <div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
          <defs>
            {stageKeys.map((k) => (
              <linearGradient key={k} id={`hyp${k}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={STAGE_LANE[k].color} stopOpacity="0.34" />
                <stop offset="100%" stopColor={STAGE_LANE[k].color} stopOpacity="0.05" />
              </linearGradient>
            ))}
          </defs>
          {}
          {ticks.map((h) => {
            const x = X((h * 3600) / 30);
            return <line key={`g${h}`} x1={x} y1={padT} x2={x} y2={baseY} stroke="#1b2231" strokeWidth="1" />;
          })}
          {}
          {runs.map((r, i) => {
            const s = STAGE_LANE[r.c]; if (!s) return null;
            const x = X(r.start), w = Math.max(0.6, X(r.start + r.len) - x), yt = rowTop(s.lane);
            return <rect key={`a${i}`} x={x} y={yt} width={w} height={baseY - yt} fill={`url(#hyp${r.c})`} />;
          })}
          {}
          {runs.map((r, i) => {
            if (i === 0) return null;
            const prev = STAGE_LANE[runs[i - 1].c], cur = STAGE_LANE[r.c];
            if (!prev || !cur) return null;
            const x = X(r.start);
            return <line key={`r${i}`} x1={x} y1={rowMid(prev.lane)} x2={x} y2={rowMid(cur.lane)}
              stroke={cur.color} strokeWidth="2" strokeLinecap="round" />;
          })}
          {}
          {runs.map((r, i) => {
            const s = STAGE_LANE[r.c]; if (!s) return null;
            const x = X(r.start), w = Math.max(0.8, X(r.start + r.len) - x);
            return <rect key={`b${i}`} x={x} y={rowTop(s.lane)} width={w} height={blockH} rx={3} fill={s.color} />;
          })}
          {}
          {ticks.map((h) => (
            <text key={`t${h}`} x={X((h * 3600) / 30)} y={H - 5} fill="#5f6980" fontSize="9" textAnchor="middle">{h}h</text>
          ))}
        </svg>
        <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[10.5px] text-mut">
          {stageKeys.map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <i className="inline-block h-[9px] w-[9px] rounded-[3px]" style={{ background: STAGE_LANE[k].color }} />
              {STAGE_LANE[k].label}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const sum = stages ? Object.values(stages).reduce((a, b) => a + b, 0) : 0;
  if (sum) {
    const order: [keyof typeof stages, string][] = [
      ["awake", "#6b7699"], ["rem", "#7c5cff"], ["light", "#4aa8ff"], ["deep", "#22406e"],
    ];
    return (
      <div className="flex h-4 overflow-hidden rounded-lg bg-bg2">
        {order.map(([k, c]) => <span key={k as string} style={{ background: c, width: `${(stages[k] / sum) * 100}%` }} />)}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-bg2 p-3 text-[11.5px] leading-snug text-faint">
      Schlafphasen (Tief/REM/Leicht/Wach) — erscheinen nach dem nächsten Oura-App-Sync.
    </div>
  );
}

export function TrendBars({ days, pick, color, unit, label, zeroBase = false }: {
  days: DayHead[]; pick: (d: DayHead) => number | null; color: string; unit?: string; label: string;
  zeroBase?: boolean;
}) {
  const vals = days.map(pick).filter((x): x is number => x != null);
  if (vals.length < 1) return null;
  const mx = maxOf(vals);

  const lo = minOf(vals);
  const mn = zeroBase ? Math.min(lo, 0) : lo - (mx - lo || 1) * 0.15;
  const rng = mx - mn || 1;
  return (
    <div className="mb-1">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[12px] font-bold uppercase tracking-wider text-mut">{label}</span>
        <span className="tnum text-[13px] font-semibold" style={{ color }}>
          {vals[vals.length - 1]}{unit}
        </span>
      </div>
      <div className="flex h-24 items-end gap-1.5">
        {days.map((d) => {
          const v = pick(d);
          const h = v == null ? 0 : ((v - mn) / rng) * 100;
          return (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex w-full items-end" style={{ height: 76 }}>
                <div className="w-full rounded-t-md" style={{ height: `${Math.max(3, h)}%`, background: v == null ? "#222a3a" : color, opacity: v == null ? 0.3 : 0.9 }} />
              </div>
              <span className="text-[9px] text-faint">{d.date.slice(8)}.{d.date.slice(5, 7)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type Tab = "today" | "vitals" | "trends";
export function TabBar({ tab, setTab, icons }: {
  tab: Tab; setTab: (t: Tab) => void; icons: Record<Tab, ReactNode>;
}) {
  const items: [Tab, string][] = [["today", "Heute"], ["vitals", "Vitalwerte"], ["trends", "Trends"]];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-[440px] items-stretch justify-around border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      {items.map(([t, label]) => (
        <button key={t} onClick={() => setTab(t)}
          className="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10.5px] font-medium transition-colors"
          style={{ color: tab === t ? "var(--color-tx)" : "var(--color-faint)" }}>
          <span style={{ opacity: tab === t ? 1 : 0.7 }}>{icons[t]}</span>
          {label}
        </button>
      ))}
    </nav>
  );
}

export function CircleChip({ icon, value, label, color, progress, dim, onClick }: {
  icon: ReactNode; value: ReactNode; label: string; color: string;

  progress?: number | null;

  dim?: boolean;
  onClick?: () => void;
}) {
  const SIZE = 68, R = 28, C = 2 * Math.PI * R;
  const hasProg = progress != null && !Number.isNaN(progress);
  const pct = hasProg ? Math.max(0, Math.min(100, progress)) / 100 : 1;
  const ringColor = dim ? "var(--color-line)" : color;
  return (
    <button onClick={onClick} type="button"
      className="flex shrink-0 flex-col items-center gap-2 pt-0.5 transition-transform active:scale-[.96]">
      <span className="relative block" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} viewBox="0 0 68 68" className="block">
          {}
          <circle cx="34" cy="34" r={R} fill="var(--color-card)" />
          {}
          <circle cx="34" cy="34" r={R} fill="none" stroke="var(--color-line)" strokeWidth="4" />
          {}
          <circle cx="34" cy="34" r={R} fill="none" stroke={ringColor} strokeWidth="4" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 34 34)"
            opacity={dim ? 0.35 : hasProg ? 1 : 0.45}
            style={{ transition: "stroke-dashoffset .7s cubic-bezier(.3,.8,.3,1)" }} />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className="mb-[3px]" style={{ color: dim ? "var(--color-faint)" : color, opacity: 0.95 }}>{icon}</span>
          <span className="tnum text-[15px] font-extrabold" style={{ color: dim ? "var(--color-faint)" : "var(--color-tx)" }}>
            {value}
          </span>
        </span>
      </span>
      <span className="max-w-[74px] text-center text-[11px] font-medium leading-tight text-mut">{label}</span>
    </button>
  );
}

export function StarrySky() {
  const stars = useMemo(() => {
    let s = 20260722;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    return Array.from({ length: 46 }, (_, i) => ({
      i,
      x: +(rnd() * 100).toFixed(2),
      y: +(rnd() * 72).toFixed(2),
      r: +(0.4 + rnd() * 1.2).toFixed(2),
      o: +(0.22 + rnd() * 0.5).toFixed(2),
      tw: rnd() < 0.42,
      delay: +(rnd() * 6).toFixed(2),
    }));
  }, []);
  return (
    <div className="starry-sky" aria-hidden="true">
      <svg preserveAspectRatio="none">
        {stars.map((st) => (
          <circle key={st.i} cx={`${st.x}%`} cy={`${st.y}%`} r={st.r} fill="#eaf0ff"
            opacity={st.o} className={st.tw ? "star-tw" : undefined}
            style={st.tw ? { animationDelay: `${st.delay}s` } : undefined} />
        ))}
      </svg>
    </div>
  );
}

const SERIF = "Georgia,'Times New Roman',serif";
const Chevron = ({ size = 18, color = "#8b94a9" }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
);

export function SerifTitle({ children, size = 26, className = "" }: { children: ReactNode; size?: number; className?: string }) {
  return <h3 className={className} style={{ fontFamily: SERIF, fontSize: size, fontWeight: 400, lineHeight: 1.12 }}>{children}</h3>;
}

const Crown = () => (
  <svg width="20" height="16" viewBox="0 0 20 16" fill="#f0b429" aria-hidden="true">
    <path d="M2 5l3 3 5-6 5 6 3-3v8H2z" />
  </svg>
);

export function ScoreHeadline({ value }: { value: number | null }) {
  const st = status(value);
  return (
    <div className="mb-4 mt-1">
      {value != null && value >= 85 && <div className="mb-0.5"><Crown /></div>}
      <div className="flex items-end gap-3">
        <span className="tnum text-[68px] font-light leading-[0.85]">{value ?? "—"}</span>
        <span className="mb-2 text-[15px] font-semibold uppercase tracking-wider" style={{ color: st.color }}>{st.word}</span>
      </div>
    </div>
  );
}

export function TypicalRangeBar({ r, color, compact = false }: {
  r: { value: number | null; min: number; max: number; lo: number; hi: number; position: 'below' | 'inside' | 'above' | null };
  color: string; compact?: boolean;
}) {
  const W = 300, H = compact ? 22 : 34, cy = compact ? 9 : 13, padX = 8;
  const span = Math.max(1, r.max - r.min);
  const x = (v: number) => padX + ((Math.min(r.max, Math.max(r.min, v)) - r.min) / span) * (W - 2 * padX);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-label={`Üblicher Bereich ${r.lo} bis ${r.hi}`}>
      <line x1={padX} x2={W - padX} y1={cy} y2={cy} stroke="var(--color-line)" strokeWidth={3} strokeLinecap="round" />
      <rect x={x(r.lo)} y={cy - 4} width={Math.max(2, x(r.hi) - x(r.lo))} height={8} rx={4} fill={color} opacity={0.35} />
      {r.value != null && (
        <circle cx={x(r.value)} cy={cy} r={compact ? 4.5 : 5.5} fill={color} stroke="var(--color-card)" strokeWidth={2} />
      )}
      {!compact && (
        <>
          <text x={x(r.lo)} y={H - 2} textAnchor="middle" fontSize={11} fill="#8b93a7" className="tnum">{r.lo}</text>
          <text x={x(r.hi)} y={H - 2} textAnchor="middle" fontSize={11} fill="#8b93a7" className="tnum">{r.hi}</text>
        </>
      )}
    </svg>
  );
}

export function Bewegungszeile({ s }: { s: string }) {
  const W = 320, H = 30, padL = 2, padR = 2, base = 22;
  const n = s.length; const bw = (W - padL - padR) / n;
  const hoehe: Record<string, number> = { '1': 2, '2': 8, '3': 14, '4': 20 };
  const farbe: Record<string, string> = { '1': '#2f3748', '2': '#5f8fd6', '3': '#e6b93c', '4': '#e05c5c' };

  const runs: { i: number; len: number; c: string }[] = [];
  for (let i = 0; i < n; i++) { const c = s[i]; const last = runs[runs.length - 1]; if (last && last.c === c) last.len++; else runs.push({ i, len: 1, c }); }
  return (
    <div className="mt-1">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-label="Bewegung im Schlaf">
        {runs.map((r) => hoehe[r.c] ? (
          <rect key={r.i} x={padL + r.i * bw} y={base - hoehe[r.c]} width={Math.max(0.5, r.len * bw)} height={hoehe[r.c]} fill={farbe[r.c] ?? '#2f3748'} />
        ) : null)}
        <text x={padL} y={H - 1} fontSize={8} fill="#8b93a7">Bewegung</text>
        <text x={W - padR} y={H - 1} textAnchor="end" fontSize={8} fill="#8b93a7">
          <tspan fill="#5f8fd6">■</tspan> unruhig <tspan fill="#e6b93c">■</tspan> wälzen <tspan fill="#e05c5c">■</tspan> aktiv
        </text>
      </svg>
    </div>
  );
}

export function WeekBars({ days, selDate, pick, dot, dotLabel = "Ruhepuls", barLabel = "Tagesform" }: {
  days: DayHead[]; selDate: string | null;
  pick: (d: DayHead) => number | null; dot: (d: DayHead) => number | null;
  dotLabel?: string; barLabel?: string;
}) {
  const last = days.slice(-7);
  if (last.length < 2) return null;
  const W = 340, H = 150, padB = 8, padT = 18, padL = 14, padR = 14;
  const n = last.length;
  const slot = (W - padL - padR) / n;
  const bw = Math.min(38, slot * 0.62);
  const barTop = padT + 6, barBot = H - padB - 22;
  const dots = last.map(dot);
  const dv = dots.filter((x): x is number => x != null);
  const dMin = dv.length ? minOf(dv) - 3 : 40, dMax = dv.length ? maxOf(dv) + 3 : 70;
  const dRng = dMax - dMin || 1;
  const cx = (i: number) => padL + slot * (i + 0.5);
  const dotY = (v: number) => barTop + (1 - (v - dMin) / dRng) * (barBot - barTop) * 0.7 + (barBot - barTop) * 0.12;
  const dotPts = last.map((d, i) => { const v = dot(d); return v == null ? null : { x: cx(i), y: dotY(v), v }; });
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
        {}
        {last.map((d, i) => {
          const s = pick(d); if (s == null) return null;
          const h = Math.max(4, (s / 100) * (barBot - barTop));
          const col = status(s).color;
          const sel = d.date === selDate;
          return <rect key={i} x={cx(i) - bw / 2} y={barBot - h} width={bw} height={h} rx={7}
            fill={col} opacity={sel ? 1 : 0.82} />;
        })}
        {}
        {dotPts.filter(Boolean).length > 1 && (
          <polyline points={dotPts.filter((p): p is { x: number; y: number; v: number } => !!p).map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none" stroke="#c9d2e6" strokeWidth="1.3" strokeDasharray="2 3" opacity="0.7" />
        )}
        {}
        {dotPts.map((p, i) => p && (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={13} fill="#fff" />
            <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0d1119">{Math.round(p.v)}</text>
          </g>
        ))}
      </svg>
      {}
      <div className="mt-1 flex items-center justify-center gap-5 text-[12.5px] text-mut">
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: "var(--color-sleep)" }} />{barLabel}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full bg-white" />{dotLabel}</span>
      </div>
    </div>
  );
}

export function FactorRow({ label, value, pct, onClick }: {
  label: string; value: string; pct: number | null; onClick?: () => void;
}) {
  const dim = pct == null;
  return (
    <button onClick={onClick} className="block w-full py-3 text-left" disabled={!onClick}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[16px]" style={{ color: dim ? "var(--color-mut)" : "var(--color-tx)" }}>{label}</span>
        <span className="flex items-center gap-1.5 text-[15px]" style={{ color: dim ? "var(--color-mut)" : "var(--color-tx)" }}>
          {value}<Chevron size={16} />
        </span>
      </div>
      <div className="h-[3px] w-full rounded-full bg-line">
        {!dim && <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(2, Math.min(100, pct ?? 0))}%` }} />}
      </div>
    </button>
  );
}

export function MetricGrid({ items }: { items: { label: string; value: string; onClick?: () => void }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((it, i) => (
        <button key={i} onClick={it.onClick} disabled={!it.onClick}
          className="relative rounded-2xl bg-card2 px-4 py-4 text-left">
          <span className="absolute right-3 top-4"><Chevron size={15} /></span>
          <div className="pr-5 text-[12px] font-semibold uppercase leading-tight tracking-wider text-mut" style={{ overflowWrap: "anywhere", minHeight: 28 }}>{it.label}</div>
          <div className="mt-2 text-[19px] text-tx">{it.value}</div>
        </button>
      ))}
    </div>
  );
}

export function DetailChartCard({ label, value, unit, sub, data, color, refLine, yMin, yMax }: {
  label: string; value: string; unit?: string; sub?: string;
  data: { m: number; v: number }[]; color: string; refLine?: number; yMin?: number; yMax?: number;
}) {
  return (
    <div className="mt-3 rounded-2xl bg-card2 px-4 pb-3 pt-4">
      <div className="mb-1 flex items-start justify-between">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-mut">{label}</span>
        <Chevron size={16} />
      </div>
      <div className="mb-2 flex items-baseline gap-1">
        <span className="tnum text-[34px] font-light leading-none">{value}</span>
        {unit && <span className="text-[14px] text-mut">{unit}</span>}
      </div>
      {sub && <div className="mb-1 text-[13px] text-mut">{sub}</div>}
      <DayChart data={data} color={color} refLine={refLine} yMin={yMin} yMax={yMax} height={140} />
    </div>
  );
}

export function LowHrChart({ data, avg, height = 190 }: {
  data: { m: number; v: number }[]; avg?: number | null; height?: number;
}) {
  if (!data || data.length < 3) {
    return <div className="grid h-[150px] place-items-center text-[12px] text-faint">Keine Herzfrequenz-Kurve für diese Nacht.</div>;
  }

  const t0 = data[0].m;
  const pts = data.map((d) => { let r = d.m - t0; if (r < 0) r += 1440; return { t: r, v: d.v }; })
    .sort((a, b) => a.t - b.t);
  const span = pts[pts.length - 1].t || 1;
  const vs = pts.map((p) => p.v);
  const dMin = minOf(vs), dMax = maxOf(vs);

  const yLo = Math.floor((dMin - 3) / 10) * 10;
  const yHi = Math.ceil((dMax + 3) / 10) * 10;
  const rng = yHi - yLo || 1;
  const W = 340, H = height, padT = 12, padB = 26, padL = 26, padR = 30;
  const X = (t: number) => padL + (t / span) * (W - padL - padR);
  const Y = (v: number) => padT + (1 - (v - yLo) / rng) * (H - padT - padB);
  const grid: number[] = [];
  for (let g = yLo; g <= yHi + 0.5; g += 10) grid.push(g);
  const avgV = (avg != null && Number.isFinite(avg)) ? avg : vs.reduce((a, b) => a + b, 0) / vs.length;
  let minI = 0; for (let i = 1; i < pts.length; i++) if (pts[i].v < pts[minI].v) minI = i;
  const startAbs = t0, endAbs = t0 + span;
  const fmtHM = (absMin: number) => {
    const mm = ((Math.round(absMin) % 1440) + 1440) % 1440;
    return `${String(Math.floor(mm / 60)).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}`;
  };

  const ticks: { t: number; label: string }[] = [];
  for (let hm = Math.ceil(startAbs / 120) * 120; hm < endAbs - 45; hm += 120) {
    ticks.push({ t: hm - startAbs, label: `${String(Math.floor(hm / 60) % 24).padStart(2, "0")} uhr` });
  }
  const line = pts.map((p) => `${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      {}
      {grid.map((g) => (
        <g key={g}>
          <line x1={padL} y1={Y(g)} x2={W - padR} y2={Y(g)} stroke="#20242c" strokeWidth="1" />
          <text x={W - padR + 5} y={Y(g) + 4} fill="#5f6980" fontSize="10">{Math.round(g)}</text>
        </g>
      ))}
      {}
      <line x1={padL} y1={Y(avgV)} x2={W - padR} y2={Y(avgV)} stroke="#c9d2e6" strokeWidth="1" strokeDasharray="2 3" opacity="0.8" />
      <text x={padL - 4} y={Y(avgV) + 4} fill="#c9d2e6" fontSize="11" textAnchor="end">{Math.round(avgV)}</text>
      {}
      <polyline points={line} fill="none" stroke="#f2f4f8" strokeWidth="1.7"
        strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {}
      <circle cx={X(pts[0].t)} cy={Y(pts[0].v)} r={3} fill="#f2f4f8" />
      <circle cx={X(pts[pts.length - 1].t)} cy={Y(pts[pts.length - 1].v)} r={3} fill="#f2f4f8" />
      {}
      <circle cx={X(pts[minI].t)} cy={Y(pts[minI].v)} r={9} fill="#ffffff" opacity="0.22" />
      <circle cx={X(pts[minI].t)} cy={Y(pts[minI].v)} r={5.5} fill="#ffffff" stroke="#11151d" strokeWidth="1.4" />
      {}
      {ticks.map((tk, i) => (
        <text key={i} x={X(tk.t)} y={H - 6} fill="#5f6980" fontSize="10" textAnchor="middle">{tk.label}</text>
      ))}
      {}
      <rect x={padL - 3} y={H - 17} width={40} height={15} rx={3} fill="#e9edf5" />
      <text x={padL + 17} y={H - 6} fill="#0d1119" fontSize="10.5" fontWeight="600" textAnchor="middle">{fmtHM(startAbs)}</text>
      <rect x={W - padR - 37} y={H - 17} width={40} height={15} rx={3} fill="#e9edf5" />
      <text x={W - padR - 17} y={H - 6} fill="#0d1119" fontSize="10.5" fontWeight="600" textAnchor="middle">{fmtHM(endAbs)}</text>
    </svg>
  );
}

export function LowHrCard({ label, value, unit, sub, data, avg }: {
  label: string; value: string; unit?: string; sub?: string;
  data: { m: number; v: number }[]; avg?: number | null;
}) {
  return (
    <div className="mt-3 rounded-2xl bg-card2 px-4 pb-3 pt-4">
      <div className="mb-1 flex items-start justify-between">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-mut">{label}</span>
        <Chevron size={16} />
      </div>
      <div className="mb-1.5 flex items-baseline gap-1">
        <span className="tnum text-[34px] font-light leading-none">{value}</span>
        {unit && <span className="text-[14px] text-mut">{unit}</span>}
      </div>
      {sub && <div className="mb-2 text-[13px] text-mut">{sub}</div>}
      <LowHrChart data={data} avg={avg} />
    </div>
  );
}

export function StressZoneCurve({ data, height = 240 }: { data: { m: number; v: number }[]; height?: number }) {
  if (!data || data.length < 2) {
    return <div className="grid h-[160px] place-items-center text-[12px] text-faint">Zu wenig Tages-HRV für eine Kurve.</div>;
  }
  const W = 340, H = height, padT = 14, padB = 26, padL = 6, padR = 96;
  const X = (m: number) => padL + (m / 1440) * (W - padL - padR);
  const Y = (v: number) => padT + (1 - (v + 1) / 2) * (H - padT - padB);
  const zones = ["Stress", "Angespannt", "Entspannung", "Ruhe"];

  const GAP = 45;
  const rawSegs: { m: number; v: number }[][] = [];
  {
    let cur: { m: number; v: number }[] = [data[0]];
    for (let i = 1; i < data.length; i++) {
      if (data[i].m - data[i - 1].m > GAP) { rawSegs.push(cur); cur = [data[i]]; } else cur.push(data[i]);
    }
    rawSegs.push(cur);
  }

  const smooth = (seg: { m: number; v: number }[]) => {
    const R = 3;
    return seg.map((p, i) => {
      let sw = 0, sv = 0;
      for (let k = -R; k <= R; k++) {
        const j = i + k; if (j < 0 || j >= seg.length) continue;
        const w = R + 1 - Math.abs(k); sw += w; sv += w * seg[j].v;
      }
      return { m: p.m, v: sv / sw };
    });
  };
  const segs = rawSegs.map(smooth);

  const spline = (seg: { m: number; v: number }[]) => {
    const P = seg.map((d) => ({ x: X(d.m), y: Y(d.v) }));
    if (P.length < 2) return "";
    let d = `M ${P[0].x.toFixed(1)} ${P[0].y.toFixed(1)}`;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] ?? P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] ?? P[i + 1];
      const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  };

  const tick = [6 * 60, 12 * 60, 18 * 60];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      {zones.map((z, i) => {
        const y = padT + (i + 0.5) / 4 * (H - padT - padB);
        const gy = padT + (i + 1) / 4 * (H - padT - padB);
        return (
          <g key={z}>
            {i < 3 && <line x1={padL} y1={gy} x2={W - padR + 4} y2={gy} stroke="#332b3a" strokeWidth="1" />}
            <text x={W - padR + 12} y={y + 4} fill="#b9a7c0" fontSize="12">{z}</text>
          </g>
        );
      })}
      {}
      {segs.slice(0, -1).map((seg, si) => {
        const a = seg[seg.length - 1], b = segs[si + 1][0];
        return <line key={`g${si}`} x1={X(a.m)} y1={Y(a.v)} x2={X(b.m)} y2={Y(b.v)}
          stroke="#8b7d90" strokeWidth="1.4" strokeDasharray="1.5 3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />;
      })}
      {}
      {segs.map((seg, si) => seg.length > 1 && (
        <path key={si} d={spline(seg)} fill="none" stroke="#efe6ee" strokeWidth="1.8"
          strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
      {}
      {segs.flat().filter((_, i) => i % 2 === 0).map((d, i) => <circle key={i} cx={X(d.m)} cy={Y(d.v)} r={1.6} fill="#efe6ee" opacity={0.8} />)}
      {tick.map((m) => (
        <text key={m} x={X(m)} y={H - 6} fill="#8b7d90" fontSize="10" textAnchor="middle">
          {String(Math.floor(m / 60)).padStart(2, "0")} Uhr
        </text>
      ))}
    </svg>
  );
}

export function ZonedHrChart({ data, resting, height = 200 }: {
  data: { m: number; v: number }[]; resting?: number | null; height?: number;
}) {
  if (!data || data.length < 2) {
    return <div className="grid h-[160px] place-items-center text-[12px] text-faint">Keine Herzfrequenz-Kurve für diesen Tag.</div>;
  }
  const W = 340, H = height, padB = 22, padT = 10, padL = 6, padR = 30;
  const yMax = 200, yMin = 0;
  const X = (m: number) => padL + (m / 1440) * (W - padL - padR);
  const Y = (v: number) => padT + (1 - (v - yMin) / (yMax - yMin)) * (H - padT - padB);
  const restHi = (resting ?? 60) + 10;
  const zone = (v: number) => (v >= 120 ? '#e0951f' : v >= 90 ? '#e6b93c' : v <= restHi ? '#4aa8ff' : '#a9d6ff');
  const GAP = 45;
  const segs: { m: number; v: number }[][] = [];
  let cur: { m: number; v: number }[] = [data[0]];
  for (let i = 1; i < data.length; i++) { if (data[i].m - data[i - 1].m > GAP) { segs.push(cur); cur = [data[i]]; } else cur.push(data[i]); }
  segs.push(cur);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {[50, 100, 150, 200].map((g) => (
        <g key={g}>
          <line x1={padL} y1={Y(g)} x2={W - padR} y2={Y(g)} stroke="#20242c" strokeWidth="1" />
          <text x={W - padR + 5} y={Y(g) + 4} fill="#5f6980" fontSize="10">{g}</text>
        </g>
      ))}
      {}
      {data.map((d, i) => <circle key={i} cx={X(d.m)} cy={Y(d.v)} r={2.4} fill={zone(d.v)} opacity={0.9} />)}
      {}
      {segs.map((seg, si) => seg.length > 1 && (
        <polyline key={si} points={seg.map((d) => `${X(d.m)},${Y(d.v)}`).join(' ')} fill="none"
          stroke="#f2f4f8" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
      {[0, 6, 12, 18].map((h) => (
        <text key={h} x={X(h * 60)} y={H - 5} fill="#5f6980" fontSize="10" textAnchor={h === 0 ? 'start' : 'middle'}>{h}:00</text>
      ))}
    </svg>
  );
}

const STRESS_PINK = "#ff5fa2";
const REST_BLUE = "#3aa8ff";
export function StressWeekBars({ days }: { days: { date: string; stressedMin: number; relaxedMin: number }[] }) {
  const last = days.slice(-7);
  const wd = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("de-DE", { weekday: "short" });
  const legend = (
    <div className="mt-1 flex items-center gap-5 pl-2 text-[12.5px] text-mut">
      <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-3.5 rounded-full" style={{ background: STRESS_PINK }} />Stress</span>
      <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-3.5 rounded-full" style={{ background: REST_BLUE }} />Ruhe</span>
    </div>
  );

  let maxMin = 0;
  for (const d of last) { if (d.stressedMin > maxMin) maxMin = d.stressedMin; if (d.relaxedMin > maxMin) maxMin = d.relaxedMin; }
  if (!last.length || maxMin <= 0) {
    return (
      <div>
        <div className="flex h-[150px] items-center justify-center rounded-2xl border border-dashed border-line px-4 text-center text-[12.5px] leading-snug text-faint">
          Noch keine Stress-/Ruhezeiten für diese Tage. Tages-Stress kommt aus der Oura-Cloud —
          im Profil „Stress aus Oura-Cloud übernehmen" holst du die volle Historie. Nach dem
          Abo-Ende kommen keine neuen Tage mehr hinzu; geholte Tage bleiben lokal erhalten.
        </div>
        {legend}
      </div>
    );
  }

  const W = 340, H = 210, padT = 16, padB = 40, padL = 10, padR = 34;
  const n = last.length, slot = (W - padL - padR) / n, bw = 9;
  // Achsen-Schritt: bis 3 h stündlich, darüber alle 2 h (wie Oura). Oberkante auf
  // ein Vielfaches des Schritts aufrunden, mit etwas Luft nach oben.
  const step = maxMin > 3 * 60 ? 2 : 1;
  const topH = Math.max(step, Math.ceil(maxMin / 60 / step) * step);
  const y0 = H - padB;
  const Y = (min: number) => y0 - (min / (topH * 60)) * (y0 - padT);
  const gridH: number[] = [];
  for (let h = step; h <= topH; h += step) gridH.push(h);
  // Nur sichtbare Balken (Wert > 0); winzige Werte auf ≥ 4 px anheben.
  const bar = (x: number, min: number, fill: string) =>
    min > 0 ? <rect x={x} y={Math.min(Y(min), y0 - 4)} width={bw} height={Math.max(4, y0 - Y(min))} rx={4} fill={fill} /> : null;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
        {gridH.map((h) => (
          <g key={h}>
            <line x1={padL} y1={Y(h * 60)} x2={W - padR} y2={Y(h * 60)} stroke="#20242c" strokeWidth="1" />
            <text x={W - padR + 6} y={Y(h * 60) + 4} fill="#5f6980" fontSize="10">{h}h</text>
          </g>
        ))}
        <line x1={padL} y1={y0} x2={W - padR} y2={y0} stroke="#2a2f3a" strokeWidth="1" />
        {last.map((d, i) => {
          const c = padL + slot * (i + 0.5);
          return (
            <g key={d.date}>
              {bar(c - bw - 1, d.stressedMin, STRESS_PINK)}
              {bar(c + 1, d.relaxedMin, REST_BLUE)}
              <text x={c} y={H - 22} textAnchor="middle" fontSize="11" fill="#8b94a9">{wd(d.date)}</text>
            </g>
          );
        })}
      </svg>
      {legend}
    </div>
  );
}
