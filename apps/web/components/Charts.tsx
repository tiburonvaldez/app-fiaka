import { money } from '@/lib/format';

// Gráficos de la maqueta, dibujados en el servidor como SVG que se estira al
// ancho del panel (viewBox fijo + width 100%).

function niceTicks(max: number, target = 4) {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / target;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 1e6; v += step) ticks.push(Math.round(v));
  return { top, ticks };
}

function kfmt(v: number): string {
  if (!v) return '$0';
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')}M`;
  return `$${Math.round(v / 1000)}k`;
}

function topRound(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function Bars({
  series,
  labels,
  colors,
  names,
  dimLast = false,
  label,
  height = 230,
}: {
  series: number[][];
  labels: string[];
  colors: string[];
  names: string[];
  /** El último mes va en curso: se pinta más tenue. */
  dimLast?: boolean;
  label: string;
  height?: number;
}) {
  const W = 680, H = height, L = 50, R = 2, T = 8, B = 30;
  const { top, ticks } = niceTicks(Math.max(0, ...series.flat()));
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const n = labels.length, gw = (W - L - R) / n, ns = series.length, gap = ns > 1 ? 3 : 0;
  const bw = Math.max(3, Math.min(ns > 1 ? 11 : 24, (gw * 0.5 - gap * (ns - 1)) / ns));
  const base = Math.round(y(0)) + 0.5;

  return (
    <div className="chart">
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {ticks.map((v) => {
          const yy = Math.round(y(v)) + 0.5;
          return (
            <g key={v}>
              <line x1={L} x2={W - R} y1={yy} y2={yy} style={{ stroke: v ? 'var(--grid)' : 'var(--axis)' }} strokeWidth="1" />
              <text className="ax" x={L - 10} y={yy} dy=".34em" textAnchor="end">{kfmt(v)}</text>
            </g>
          );
        })}
        {labels.map((lb, i) => {
          const cx = L + gw * i + gw / 2, gwid = ns * bw + (ns - 1) * gap;
          return (
            <g key={`${lb}-${i}`}>
              {series.map((s, j) => {
                const x = cx - gwid / 2 + j * (bw + gap), yt = y(s[i] ?? 0);
                return (
                  <path key={j} d={topRound(x, yt, bw, base - yt, 2.5)} style={{ fill: colors[j] }} opacity={dimLast && i === n - 1 ? 0.42 : 1}>
                    <title>{`${names[j]} · ${lb}: ${money(s[i] ?? 0)}`}</title>
                  </path>
                );
              })}
              <text className="ax" x={cx} y={H - 9} textAnchor="middle">{lb}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Donut({ items, total, size = 172, sw = 16 }: { items: { n: string; v: number; c: string }[]; total: number; size?: number; sw?: number }) {
  const r = (size - sw) / 2, C = 2 * Math.PI * r, c = size / 2;
  let off = 0;
  return (
    <svg className="donut" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Gasto por categoría">
      {total > 0 && items.map((it) => {
        const len = (C * it.v) / total, gap = Math.min(2, len * 0.3);
        const el = (
          <circle
            key={it.n}
            cx={c} cy={c} r={r} fill="none" style={{ stroke: it.c }} strokeWidth={sw}
            strokeDasharray={`${(len - gap).toFixed(2)} ${(C - len + gap).toFixed(2)}`}
            strokeDashoffset={(-off).toFixed(2)}
            transform={`rotate(-90 ${c} ${c})`}
          >
            <title>{`${it.n}: ${money(it.v)}`}</title>
          </circle>
        );
        off += len;
        return el;
      })}
      {total === 0 && <circle cx={c} cy={c} r={r} fill="none" style={{ stroke: 'var(--fill-2)' }} strokeWidth={sw} />}
      <text className="d-l" x={c} y={c - 6} textAnchor="middle">Gastado</text>
      <text className="d-v" x={c} y={c + 15} textAnchor="middle">{money(total)}</text>
    </svg>
  );
}
