// Gráficos em SVG, sem biblioteca. Cada gráfico tem descrição em texto (role="img") e os mesmos dados numa tabela ao lado,
// então nada depende só da cor: medida da família = círculo vazado; do profissional = círculo cheio.

import { niceTicks } from '../domain/axis';
import { Z_LINES, zCurves, type GrowthRow } from '../domain/growth';
import { measurementDecimals, measurementLabel, measurementUnit } from '../domain/labels';
import { Formats } from '../domain/formats';
import type { BodyMeasurementType, Sex } from '../domain/types';

const W = 640;
const H = 340;
const PAD = { l: 54, r: 44, t: 16, b: 44 };

const Z_LABEL: Record<number, string> = { '-3': '−3', '-2': '−2', '0': '0', '2': '+2', '3': '+3' };

export function GrowthChart({ type, sex, rows }: { type: BodyMeasurementType; sex: Sex; rows: GrowthRow[] }) {
  const plotted = rows.filter((r) => r.status === 'OK');
  const corrected = plotted.some((r) => r.corrected);
  const maxMonth = Math.max(0, ...plotted.map((r) => r.curveMonths));
  const xMax = Math.min(24, Math.max(6, Math.ceil(maxMonth) + 2));
  const step = xMax <= 6 ? 1 : xMax <= 12 ? 2 : 4;
  const xTicks = Array.from({ length: Math.floor(xMax / step) + 1 }, (_, i) => i * step);

  const curves = zCurves(type, sex).filter((c) => c.x <= xMax);
  const ys = [...plotted.map((r) => r.value), ...curves.flatMap((c) => [c.values[0], c.values[4]])];
  const yTicks = niceTicks(Math.min(...ys), Math.max(...ys), 5);
  const y0 = yTicks[0];
  const y1 = yTicks[yTicks.length - 1];
  const sx = (x: number) => PAD.l + (x / xMax) * (W - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + (1 - (y - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const decimals = type === 'WEIGHT' ? 1 : 0;

  const lineOf = (idx: number) => curves.map((c, i) => `${i === 0 ? 'M' : 'L'}${sx(c.x).toFixed(1)},${sy(c.values[idx]).toFixed(1)}`).join(' ');
  const band = `M${curves.map((c) => `${sx(c.x).toFixed(1)},${sy(c.values[3]).toFixed(1)}`).join(' L')} L${[...curves].reverse().map((c) => `${sx(c.x).toFixed(1)},${sy(c.values[1]).toFixed(1)}`).join(' L')} Z`;
  const path = plotted.map((r, i) => `${i === 0 ? 'M' : 'L'}${sx(r.curveMonths).toFixed(1)},${sy(r.value).toFixed(1)}`).join(' ');

  const last = plotted[plotted.length - 1];
  const description = `Curva de ${measurementLabel[type].toLowerCase()} para a idade, padrão da OMS. ${plotted.length} ${plotted.length === 1 ? 'medida' : 'medidas'} no gráfico${last && last.z !== null ? `; a última tem escore z ${last.z.toFixed(2).replace('.', ',')}` : ''}.`;
  const unit = measurementUnit[type];

  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={description}>
        {yTicks.map((v) => (
          <g key={v}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} />
            <text x={PAD.l - 6} y={sy(v) + 4} textAnchor="end">{Formats.decimal(v, decimals)}</text>
          </g>
        ))}
        {xTicks.map((m) => (
          <g key={m}>
            <line className="grid" x1={sx(m)} x2={sx(m)} y1={PAD.t} y2={H - PAD.b} />
            <text x={sx(m)} y={H - PAD.b + 16} textAnchor="middle">{m}</text>
          </g>
        ))}
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle">{corrected ? 'Idade corrigida (meses)' : 'Idade (meses)'}</text>
        <text x={12} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(PAD.t + H - PAD.b) / 2})`}>{measurementLabel[type]} ({unit})</text>
        <path className="z-band" d={band} />
        {Z_LINES.map((z, idx) => (
          <g key={z}>
            <path className={`z-line${z === 0 ? ' median' : Math.abs(z) === 3 ? ' edge' : ''}`} d={lineOf(idx)} />
            <text x={W - PAD.r + 6} y={sy(curves[curves.length - 1].values[idx]) + 4}>{Z_LABEL[z]}</text>
          </g>
        ))}
        {plotted.length > 1 && <path className="series" d={path} />}
        {plotted.map((r) => (
          <circle key={`${r.date}-${r.atBirth}`} className={r.origin === 'FAMILY' ? 'pt-family' : 'pt-pro'} cx={sx(r.curveMonths)} cy={sy(r.value)} r={5}>
            <title>{`${Formats.date(r.date)}: ${Formats.decimal(r.value, measurementDecimals[type])} ${unit}${r.z !== null ? `, z ${r.z.toFixed(2).replace('.', ',')}` : ''}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="legend">
        <span>
          <svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" className="pt-family" /></svg> Informada pela família
        </span>
        <span>
          <svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" className="pt-pro" /></svg> Registrada pelo profissional
        </span>
        <span>Faixa azul: de −2 a +2 escores z. Tracejado: mediana. Linhas vermelhas: −3 e +3.</span>
      </figcaption>
    </figure>
  );
}

// --- Gráfico de linhas genérico (pré-natal) ---

export interface LineSeries {
  name: string;
  points: { x: number; y: number }[];
  /** 'second' desenha tracejado vermelho (por exemplo, a pressão mínima). */
  style?: 'main' | 'second';
}

export function LineChart({
  description,
  series,
  xMax,
  xLabel,
  yLabel,
  marks,
  band,
  yWhole,
  yDecimals = 0,
}: {
  description: string;
  series: LineSeries[];
  xMax: number;
  xLabel: string;
  yLabel: string;
  /** Linhas horizontais de referência, com rótulo. */
  marks?: { y: number; label: string }[];
  /** Faixa de referência (por exemplo, 120 a 160 bpm). */
  band?: { min: number; max: number };
  yWhole?: boolean;
  yDecimals?: number;
}) {
  const all = series.flatMap((s) => s.points);
  const ys = [...all.map((p) => p.y), ...(marks ?? []).map((m) => m.y), ...(band ? [band.min, band.max] : [])];
  const yTicks = niceTicks(Math.min(...ys), Math.max(...ys), 4, yWhole);
  const y0 = yTicks[0];
  const y1 = yTicks[yTicks.length - 1];
  const step = xMax <= 12 ? 2 : xMax <= 24 ? 4 : 5;
  const xTicks = Array.from({ length: Math.floor(xMax / step) + 1 }, (_, i) => i * step);
  const sx = (x: number) => PAD.l + (x / xMax) * (W - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + (1 - (y - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const pathOf = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');

  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={description}>
        {yTicks.map((v) => (
          <g key={v}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} />
            <text x={PAD.l - 6} y={sy(v) + 4} textAnchor="end">{Formats.decimal(v, yDecimals)}</text>
          </g>
        ))}
        {xTicks.map((x) => (
          <g key={x}>
            <line className="grid" x1={sx(x)} x2={sx(x)} y1={PAD.t} y2={H - PAD.b} />
            <text x={sx(x)} y={H - PAD.b + 16} textAnchor="middle">{x}</text>
          </g>
        ))}
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle">{xLabel}</text>
        <text x={12} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(PAD.t + H - PAD.b) / 2})`}>{yLabel}</text>
        {band && <rect className="ref-band" x={PAD.l} y={sy(band.max)} width={W - PAD.l - PAD.r} height={sy(band.min) - sy(band.max)} />}
        {marks?.map((m) => (
          <g key={m.label}>
            <line className="ref" x1={PAD.l} x2={W - PAD.r} y1={sy(m.y)} y2={sy(m.y)} />
            <text x={W - PAD.r + 4} y={sy(m.y) + 4}>{m.label}</text>
          </g>
        ))}
        {series.map((s) => (
          <g key={s.name}>
            {s.points.length > 1 && <path className={`series${s.style === 'second' ? ' second' : ''}`} d={pathOf(s.points)} />}
            {s.points.map((p) => (
              <circle key={`${s.name}-${p.x}`} className="pt-pro" cx={sx(p.x)} cy={sy(p.y)} r={4}>
                <title>{`${s.name}: ${Formats.decimal(p.y, yDecimals)} (semana ${Formats.decimal(p.x, 1)})`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      {series.length > 1 && (
        <figcaption className="legend">
          {series.map((s) => (
            <span key={s.name}>
              {s.style === 'second' ? '┅' : '━'} {s.name}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
