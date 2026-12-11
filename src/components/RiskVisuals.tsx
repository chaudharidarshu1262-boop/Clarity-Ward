import React, { useState } from 'react';
import type { RiskDriver, TrajectoryPoint, VitalHistoryPoint } from '../types/clinical';

export function ShapDriversChart({ drivers }: { drivers: RiskDriver[] }) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const maxAbs = Math.max(25, ...drivers.map((d) => Math.abs(d.impactWeight)));

  if (!drivers || drivers.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-slate-500">
        Run an AI risk assessment to generate feature-level risk attribution.
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-100">
      {drivers.map((driver, idx) => {
        const isIncreasing = driver.direction === 'increasing' || driver.impactWeight >= 0;
        const widthPct = Math.min(100, Math.round((Math.abs(driver.impactWeight) / maxAbs) * 100));
        const isOpen = expandedIndex === idx;

        return (
          <div key={`${driver.factor}-${idx}`} className="py-3">
            <button
              type="button"
              onClick={() => setExpandedIndex(isOpen ? null : idx)}
              className="w-full text-left group focus:outline-none"
            >
              <div className="flex items-center justify-between gap-4 mb-1.5">
                <div className="min-w-0">
                  <span className="text-sm font-medium text-slate-900 group-hover:text-teal-700 transition-colors">
                    {driver.factor}
                  </span>
                  <span className="ml-2 text-xs text-slate-500 font-mono tabular-nums">
                    {driver.currentValue} · ref {driver.normalRange}
                  </span>
                </div>
                <span
                  className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                    isIncreasing ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {driver.impactWeight > 0 ? `+${driver.impactWeight}` : driver.impactWeight} pts
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 items-center h-2 bg-slate-100 rounded-sm overflow-hidden">
                <div className="flex justify-end h-full">
                  {!isIncreasing && (
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
                <div className="flex justify-start h-full">
                  {isIncreasing && (
                    <div
                      className={`h-full transition-all duration-300 ${
                        driver.impactWeight >= 18 ? 'bg-red-600' : 'bg-amber-600'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
              </div>
            </button>

            {isOpen && (
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                {driver.clinicalRationale}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function TrajectoryChart({ points }: { points: TrajectoryPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!points || points.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-sm text-slate-500">
        Trajectory forecast unavailable. Re-run AI assessment to compute.
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padLeft = 38;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (i: number) =>
    padLeft + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const getY = (val: number) => padTop + ((100 - Math.min(100, Math.max(0, val))) / 100) * plotH;

  const baselinePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.baselineRisk).toFixed(1)}`)
    .join(' ');

  const interventionPath = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.withInterventionRisk).toFixed(1)}`
    )
    .join(' ');

  const areaPath = [
    ...points.map(
      (p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.baselineRisk).toFixed(1)}`
    ),
    ...points
      .slice()
      .reverse()
      .map((p, idx) => {
        const origIdx = points.length - 1 - idx;
        return `L ${getX(origIdx).toFixed(1)} ${getY(p.withInterventionRisk).toFixed(1)}`;
      }),
    'Z',
  ].join(' ');

  const criticalY = getY(75);
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-3 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-3 h-0.5 bg-red-600 inline-block" />
            Unmitigated Baseline
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-3 h-0.5 bg-teal-700 inline-block" />
            With Recommended Interventions
          </span>
        </div>
        {activePoint && (
          <div className="font-mono tabular-nums text-slate-600">
            {activePoint.horizon}: Baseline {activePoint.baselineRisk}% · Mitigated{' '}
            <span className="text-teal-700 font-semibold">
              {activePoint.withInterventionRisk}%
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label="72-hour predicted patient risk trajectory"
      >
        {/* Critical Zone Band >= 75 */}
        <rect
          x={padLeft}
          y={padTop}
          width={plotW}
          height={criticalY - padTop}
          fill="#FEF2F2"
          opacity={0.75}
        />

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={tick === 75 ? '#FCA5A5' : '#E2E8F0'}
                strokeDasharray={tick === 75 ? '4 3' : undefined}
                strokeWidth={1}
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <text
          x={padLeft + 6}
          y={padTop + 12}
          className="fill-red-700 text-[10px] font-medium"
        >
          Critical Threshold (75+)
        </text>

        <path d={areaPath} fill="#0F766E" opacity={0.08} />
        <path
          d={baselinePath}
          fill="none"
          stroke="#DC2626"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={interventionPath}
          fill="none"
          stroke="#0F766E"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((p, i) => {
          const cx = getX(i);
          const cyBase = getY(p.baselineRisk);
          const cyInt = getY(p.withInterventionRisk);
          const isHovered = hoveredIdx === i;

          return (
            <g
              key={p.horizon}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <line
                x1={cx}
                y1={padTop}
                x2={cx}
                y2={height - padBottom}
                stroke={isHovered ? '#94A3B8' : 'transparent'}
                strokeDasharray="2 2"
                strokeWidth={1}
              />
              <circle
                cx={cx}
                cy={cyBase}
                r={isHovered ? 4.5 : 3}
                fill="#FFFFFF"
                stroke="#DC2626"
                strokeWidth={2}
              />
              <circle
                cx={cx}
                cy={cyInt}
                r={isHovered ? 4.5 : 3}
                fill="#FFFFFF"
                stroke="#0F766E"
                strokeWidth={2}
              />
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {p.horizon}
              </text>
              <rect
                x={cx - 20}
                y={padTop}
                width={40}
                height={plotH}
                fill="transparent"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function VitalsSparkline({
  history,
  metric,
  label,
  unit,
  color = '#0F766E',
}: {
  history: VitalHistoryPoint[];
  metric: keyof Pick<VitalHistoryPoint, 'hr' | 'sbp' | 'spo2' | 'lactate' | 'riskScore'>;
  label: string;
  unit: string;
  color?: string;
}) {
  if (!history || history.length === 0) return null;
  const values = history.map((h) => Number(h[metric]));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;

  const w = 180;
  const h = 44;
  const pad = 6;
  const pts = values.map((v, i) => {
    const x = pad + (values.length === 1 ? (w - pad * 2) / 2 : (i / (values.length - 1)) * (w - pad * 2));
    const y = h - pad - ((v - minVal) / range) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const latest = values[values.length - 1];
  const first = values[0];
  const delta = Number((latest - first).toFixed(1));

  return (
    <div className="py-2.5 border-b border-slate-100 last:border-b-0 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-600">{label}</div>
        <div className="flex items-baseline gap-2 mt-0.5">
          <span className="text-base font-mono font-semibold tabular-nums text-slate-900">
            {latest}
            <span className="text-xs font-normal text-slate-500 ml-1">{unit}</span>
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {delta > 0 ? `+${delta}` : delta} / 20h
          </span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-36 h-11 shrink-0">
        <polyline
          fill="none"
          stroke={color}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts.join(' ')}
        />
        {values.length > 0 && (
          <circle
            cx={Number(pts[pts.length - 1].split(',')[0])}
            cy={Number(pts[pts.length - 1].split(',')[1])}
            r={2.8}
            fill={color}
          />
        )}
      </svg>
    </div>
  );
}

export function ModelValidationCharts() {
  const rocPoints = [
    [0, 0],
    [0.04, 0.34],
    [0.09, 0.58],
    [0.16, 0.76],
    [0.26, 0.87],
    [0.41, 0.94],
    [0.62, 0.98],
    [1, 1],
  ];

  const calPoints = [
    [0.1, 0.09],
    [0.25, 0.24],
    [0.45, 0.43],
    [0.65, 0.67],
    [0.82, 0.80],
    [0.93, 0.92],
  ];

  const size = 240;
  const pad = 32;
  const inner = size - pad * 2;
  const mapX = (x: number) => pad + x * inner;
  const mapY = (y: number) => size - pad - y * inner;

  const rocPath = rocPoints
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${mapX(x).toFixed(1)} ${mapY(y).toFixed(1)}`)
    .join(' ');
  const calPath = calPoints
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${mapX(x).toFixed(1)} ${mapY(y).toFixed(1)}`)
    .join(' ');

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900">Receiver Operating Characteristic</h3>
          <span className="text-xs font-mono tabular-nums text-teal-700 font-semibold">
            AUROC 0.91
          </span>
        </div>
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px] mx-auto block">
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line
                x1={pad}
                y1={mapY(t)}
                x2={size - pad}
                y2={mapY(t)}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <line
                x1={mapX(t)}
                y1={pad}
                x2={mapX(t)}
                y2={size - pad}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <text x={pad - 6} y={mapY(t) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {t.toFixed(1)}
              </text>
              <text x={mapX(t)} y={size - pad + 14} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
                {t.toFixed(1)}
              </text>
            </g>
          ))}
          <line
            x1={mapX(0)}
            y1={mapY(0)}
            x2={mapX(1)}
            y2={mapY(1)}
            stroke="#CBD5E1"
            strokeDasharray="4 4"
            strokeWidth={1}
          />
          <path d={rocPath} fill="none" stroke="#0F766E" strokeWidth={2.25} />
          <text x={size / 2} y={size - 4} textAnchor="middle" className="fill-slate-500 text-[9px]">
            False Positive Rate (1 - Specificity)
          </text>
        </svg>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900">Probability Calibration</h3>
          <span className="text-xs font-mono tabular-nums text-slate-700 font-semibold">
            Brier Score 0.082
          </span>
        </div>
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px] mx-auto block">
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line
                x1={pad}
                y1={mapY(t)}
                x2={size - pad}
                y2={mapY(t)}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <line
                x1={mapX(t)}
                y1={pad}
                x2={mapX(t)}
                y2={size - pad}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <text x={pad - 6} y={mapY(t) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {t.toFixed(1)}
              </text>
              <text x={mapX(t)} y={size - pad + 14} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
                {t.toFixed(1)}
              </text>
            </g>
          ))}
          <line
            x1={mapX(0)}
            y1={mapY(0)}
            x2={mapX(1)}
            y2={mapY(1)}
            stroke="#CBD5E1"
            strokeDasharray="4 4"
            strokeWidth={1}
          />
          <path d={calPath} fill="none" stroke="#0284C7" strokeWidth={2.25} />
          {calPoints.map(([x, y], i) => (
            <circle
              key={i}
              cx={mapX(x)}
              cy={mapY(y)}
              r={3.2}
              fill="#FFFFFF"
              stroke="#0284C7"
              strokeWidth={2}
            />
          ))}
          <text x={size / 2} y={size - 4} textAnchor="middle" className="fill-slate-500 text-[9px]">
            Predicted Risk Probability
          </text>
        </svg>
      </div>
    </div>
  );
}
