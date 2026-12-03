import React, { useState } from 'react';
import { SteeringScores } from '../engine/cropSteeringEngine';

interface RadarChartProps {
  scores: SteeringScores;
  gbiScore: number;
}

interface AxisMeta {
  key: keyof SteeringScores;
  shortLabel: string;
  code: string;
  weight: string;
  weightNum: number;
}

const AXES: AxisMeta[] = [
  { key: 'gbi_stem_score', shortLabel: '줄기 직경 D', code: 'gbi_stem_score', weight: '30%', weightNum: 0.30 },
  { key: 'gbi_transp_score', shortLabel: '일일 증산량 T', code: 'gbi_transp_score', weight: '25%', weightNum: 0.25 },
  { key: 'gbi_dryback_score', shortLabel: '야간 드라이백 W', code: 'gbi_dryback_score', weight: '25%', weightNum: 0.25 },
  { key: 'gbi_truss_leaf_score', shortLabel: '화방·엽자세 A', code: 'gbi_truss_leaf_score', weight: '10%', weightNum: 0.10 },
  { key: 'gbi_spad_score', shortLabel: '엽색 SPAD C', code: 'gbi_spad_score', weight: '10%', weightNum: 0.10 },
];

export const RadarChart: React.FC<RadarChartProps> = ({ scores, gbiScore }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 104;

  // Map -0.50 .. +0.50 to radius 18 .. maxR (so 0.0 sits cleanly at mid-radius ~61)
  const scoreToR = (val: number) => {
    const norm = (val + 0.5) / 1.0; // 0 .. 1
    return 18 + Math.max(0, Math.min(1, norm)) * (maxR - 18);
  };

  const angleFor = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / AXES.length;

  const pointAt = (i: number, r: number) => {
    const a = angleFor(i);
    return {
      x: cx + r * Math.cos(a),
      y: cy + r * Math.sin(a),
    };
  };

  const rings = [-0.5, -0.25, 0.0, 0.25, 0.5];

  const dataPoints = AXES.map((ax, i) => {
    const val = scores[ax.key];
    return pointAt(i, scoreToR(val));
  });
  const dataPolygon = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const zeroPoints = AXES.map((_, i) => pointAt(i, scoreToR(0.0)));
  const zeroPolygon = zeroPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const polyStroke =
    gbiScore >= 0.2
      ? '#d97706'
      : gbiScore <= -0.2
        ? '#0284c7'
        : '#059669';
  const polyFill =
    gbiScore >= 0.2
      ? 'rgba(217, 119, 6, 0.14)'
      : gbiScore <= -0.2
        ? 'rgba(2, 132, 199, 0.14)'
        : 'rgba(5, 150, 105, 0.14)';

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[340px]">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label="GBI 5축 진단 레이더 차트"
        >
          {/* Concentric pentagons */}
          {rings.map((ringVal) => {
            const r = scoreToR(ringVal);
            const pts = AXES.map((_, i) => pointAt(i, r))
              .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(' ');
            const isZero = ringVal === 0.0;
            return (
              <polygon
                key={ringVal}
                points={pts}
                fill="none"
                stroke={isZero ? '#64748b' : '#e2e8f0'}
                strokeWidth={isZero ? 1.5 : 1}
                strokeDasharray={isZero ? '4 3' : undefined}
              />
            );
          })}

          {/* Radial axes */}
          {AXES.map((_, i) => {
            const outer = pointAt(i, maxR);
            return (
              <line
                key={i}
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="#cbd5e1"
                strokeWidth={1}
              />
            );
          })}

          {/* Zero reference polygon subtle fill */}
          <polygon points={zeroPolygon} fill="rgba(100, 116, 139, 0.04)" stroke="none" />

          {/* Ring scale labels along top axis */}
          {[-0.5, 0.0, 0.5].map((rv) => {
            const p = pointAt(0, scoreToR(rv));
            return (
              <text
                key={rv}
                x={p.x + 6}
                y={p.y + 3}
                className="fill-slate-400 font-mono text-[9px] tabular-nums"
              >
                {rv > 0 ? `+${rv.toFixed(2)}` : rv.toFixed(2)}
              </text>
            );
          })}

          {/* Data polygon */}
          <polygon
            points={dataPolygon}
            fill={polyFill}
            stroke={polyStroke}
            strokeWidth={2}
            strokeLinejoin="round"
          />

          {/* Data vertices */}
          {dataPoints.map((pt, i) => {
            const val = scores[AXES[i].key];
            const isHovered = hoveredIdx === i;
            return (
              <g key={AXES[i].key}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 6 : 4}
                  fill={val > 0 ? '#d97706' : val < 0 ? '#0284c7' : '#059669'}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                  className="cursor-pointer transition-transform duration-150"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              </g>
            );
          })}

          {/* Axis labels */}
          {AXES.map((ax, i) => {
            const labelPos = pointAt(i, maxR + 28);
            const val = scores[ax.key];
            const anchor =
              Math.abs(labelPos.x - cx) < 12
                ? 'middle'
                : labelPos.x > cx
                  ? 'start'
                  : 'end';
            return (
              <g
                key={ax.key}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <text
                  x={labelPos.x}
                  y={labelPos.y - 4}
                  textAnchor={anchor}
                  className="fill-slate-700 text-[11px] font-semibold"
                >
                  {ax.shortLabel} ({ax.weight})
                </text>
                <text
                  x={labelPos.x}
                  y={labelPos.y + 11}
                  textAnchor={anchor}
                  className={`font-mono text-[11px] font-medium tabular-nums ${
                    val > 0
                      ? 'fill-amber-700'
                      : val < 0
                        ? 'fill-sky-700'
                        : 'fill-emerald-700'
                  }`}
                >
                  {val > 0 ? `+${val.toFixed(2)}` : val.toFixed(2)}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && (
          <div className="mt-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2">
            <span className="font-mono font-medium text-slate-900">
              {AXES[hoveredIdx].code}
            </span>
            <span className="font-mono tabular-nums text-slate-600">
              점수 {scores[AXES[hoveredIdx].key] > 0 ? `+${scores[AXES[hoveredIdx].key].toFixed(2)}` : scores[AXES[hoveredIdx].key].toFixed(2)} × 가중치 {AXES[hoveredIdx].weight} ={' '}
              <strong className="text-slate-900">
                {(scores[AXES[hoveredIdx].key] * AXES[hoveredIdx].weightNum).toFixed(4)}
              </strong>
            </span>
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-center gap-4 text-[11px] text-slate-500">
        <span>중심(-0.50): 생식 편향</span>
        <span aria-hidden="true">·</span>
        <span>점선(0.00): 균형 기준</span>
        <span aria-hidden="true">·</span>
        <span>외곽(+0.50): 영양 편향</span>
      </div>
    </div>
  );
};
