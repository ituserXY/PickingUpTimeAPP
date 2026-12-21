import { useId } from 'react';

/* ------------------------------------------------------------
   Bar chart (HTML/CSS)
   ------------------------------------------------------------ */
interface BarDatum {
  label: string;
  value: number;
  highlight?: boolean;
  color?: string;
}

interface BarChartProps {
  data: BarDatum[];
  color?: string;
  unit?: string;
  height?: number;
}

export function BarChart({ data, color = 'var(--accent)', unit = '', height = 210 }: BarChartProps) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const niceMax = max <= 4 ? 4 : Math.ceil(max / 2) * 2;
  const mid = Math.round(niceMax / 2);
  return (
    <div className="chart" style={{ height }}>
      <div className="chart-y">
        <span>{niceMax}</span>
        <span>{mid}</span>
        <span>0</span>
      </div>
      <div className="chart-main">
        <div className="chart-grid">
          <i />
          <i />
          <i />
        </div>
        <div className="bar-cols">
          {data.map((d, i) => {
            const pct = d.value > 0 ? Math.max(4, (d.value / niceMax) * 100) : 0;
            return (
              <div key={`${d.label}-${i}`} className={`bar-col ${d.highlight ? 'highlight' : ''}`} title={`${d.label}：${d.value}${unit}`}>
                <div className="bar-area">
                  {d.value > 0 && <span className="bar-val">{d.value}</span>}
                  <i
                    style={{
                      height: `${pct}%`,
                      background: d.highlight ? d.color || color : `color-mix(in srgb, ${d.color || color} 38%, var(--surface))`,
                    }}
                  />
                </div>
                <span className="bar-label">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   Area chart (SVG smooth line)
   ------------------------------------------------------------ */
interface AreaDatum {
  label: string;
  value: number;
}

interface AreaChartProps {
  data: AreaDatum[];
  color?: string;
  height?: number;
  unit?: string;
}

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export function AreaChart({ data, color = 'var(--accent)', height = 210, unit = '' }: AreaChartProps) {
  const gradientId = useId().replace(/:/g, '');
  const W = 560;
  const H = 200;
  const padL = 36;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(30, ...data.map((d) => d.value));
  const niceMax = Math.max(60, Math.ceil(rawMax / 60) * 60);
  const points = data.map((d, i) => ({
    x: padL + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW),
    y: padT + plotH - (Math.max(0, d.value) / niceMax) * plotH,
  }));
  const line = smoothPath(points);
  const area =
    points.length > 0
      ? `${line} L ${points[points.length - 1].x} ${padT + plotH} L ${points[0].x} ${padT + plotH} Z`
      : '';

  const yTicks = [niceMax, (niceMax * 2) / 3, niceMax / 3, 0];
  const labelEvery = data.length <= 8 ? 1 : data.length <= 15 ? 2 : 5;

  return (
    <div className="area-chart" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="趋势图">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {yTicks.map((t, i) => {
          const y = padT + (i / (yTicks.length - 1)) * plotH;
          return (
            <g key={t + '-' + i}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--line)" strokeWidth="1" strokeDasharray={i === yTicks.length - 1 ? undefined : '3 5'} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--ink-3)">
                {t}
              </text>
            </g>
          );
        })}
        {area && <path d={area} fill={`url(#${gradientId})`} />}
        {line && <path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill="var(--surface)" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke">
              <title>{`${data[i].label}：${data[i].value}${unit}`}</title>
            </circle>
          </g>
        ))}
        {data.map((d, i) => {
          if (i % labelEvery !== 0 && i !== data.length - 1) return null;
          const x = points[i]?.x ?? padL;
          const anchor = i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle';
          return (
            <text key={`${d.label}-${i}`} x={x} y={H - 8} textAnchor={anchor} fontSize="10.5" fill="var(--ink-3)">
              {d.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------
   Donut chart
   ------------------------------------------------------------ */
interface DonutDatum {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  data: DonutDatum[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerSub?: string;
}

export function DonutChart({ data, size = 176, thickness = 22, centerLabel, centerSub }: DonutChartProps) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let acc = 0;

  return (
    <div className="donut-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-3)" strokeWidth={thickness} />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {total > 0 &&
            data.map((d) => {
              if (d.value <= 0) return null;
              const fraction = d.value / total;
              const dash = Math.max(0, fraction * circumference - 3);
              const offset = -acc * circumference;
              acc += fraction;
              return (
                <circle
                  key={d.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={d.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                >
                  <title>{`${d.label}：${d.value} 项`}</title>
                </circle>
              );
            })}
        </g>
      </svg>
      <div className="donut-center">
        <strong className="num">{centerLabel ?? total}</strong>
        <span>{centerSub ?? '项待办'}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   Heatmap
   ------------------------------------------------------------ */
interface HeatCell {
  date: string;
  level: 0 | 1 | 2 | 3 | 4;
  detail: string;
}

interface HeatmapProps {
  cells: HeatCell[];
  weeks: number;
  monthLabels: string[];
}

export function Heatmap({ cells, weeks, monthLabels }: HeatmapProps) {
  return (
    <div className="heatmap">
      <div className="heatmap-months" style={{ gridTemplateColumns: `repeat(${weeks}, 13px)` }}>
        {monthLabels.map((m, i) => (
          <span key={i}>{m}</span>
        ))}
      </div>
      <div className="heatmap-body">
        <div className="heatmap-weekdays">
          <span>一</span>
          <span />
          <span>三</span>
          <span />
          <span>五</span>
          <span />
          <span>日</span>
        </div>
        <div className="heatmap-grid" style={{ gridTemplateRows: `repeat(7, 13px)`, gridTemplateColumns: `repeat(${weeks}, 13px)` }}>
          {cells.map((c) => (
            <div key={c.date} className={`heat-cell level-${c.level}`} title={c.detail} />
          ))}
        </div>
      </div>
      <div className="heatmap-legend">
        <span>少</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <i key={l} className={`heat-cell level-${l}`} />
        ))}
        <span>多</span>
      </div>
    </div>
  );
}
