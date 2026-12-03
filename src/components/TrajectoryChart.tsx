import React, { useState } from 'react';
import { SimulationStepRecord } from '../engine/cropSteeringEngine';

interface TrajectoryChartProps {
  history: SimulationStepRecord[];
}

export const TrajectoryChart: React.FC<TrajectoryChartProps> = ({ history }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 250;
  const padL = 52;
  const padR = 54;
  const padT = 22;
  const padB = 34;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const count = Math.max(history.length, 2);
  const xFor = (idx: number) =>
    history.length <= 1 ? padL + plotW / 2 : padL + (idx / (count - 1)) * plotW;

  // Left Y axis: gbi_score in [-0.55, +0.55]
  const yGbi = (val: number) => {
    const clamped = Math.max(-0.55, Math.min(0.55, val));
    return padT + ((0.55 - clamped) / 1.1) * plotH;
  };

  // Right Y axis: cn_ratio in [0.60, 1.40]
  const yCn = (val: number) => {
    const clamped = Math.max(0.6, Math.min(1.4, val));
    return padT + ((1.4 - clamped) / 0.8) * plotH;
  };

  const gbiPoints = history
    .map((pt, i) => `${xFor(i).toFixed(1)},${yGbi(pt.gbi_score).toFixed(1)}`)
    .join(' ');

  const cnPoints = history
    .map((pt, i) => `${xFor(i).toFixed(1)},${yCn(pt.cn_ratio).toFixed(1)}`)
    .join(' ');

  const cnBandTop = yCn(1.1);
  const cnBandBottom = yCn(0.9);
  const gbiBandTop = yGbi(0.2);
  const gbiBandBottom = yGbi(-0.2);

  const stageBadgeColor = (stage: string) => {
    if (stage === 'STANDBY') return '#059669';
    if (stage === 'GEN_2' || stage === 'VEG_2') return '#dc2626';
    return '#d97706';
  };

  const activePoint =
    hoverIdx !== null && history[hoverIdx]
      ? history[hoverIdx]
      : history[history.length - 1];

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-0.5 bg-slate-900" />
            <span className="font-mono">gbi_score</span> (좌축)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-0.5 border-t-2 border-dashed border-emerald-600" />
            <span className="font-mono">cn_ratio</span> (우축)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-xs bg-emerald-500/15 border border-emerald-500/30" />
            C/N 정상 밴드 (0.90~1.10)
          </span>
        </div>

        {activePoint && (
          <div className="font-mono text-xs tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1">
            Day {activePoint.day} · stage{' '}
            <strong className="text-slate-900">{activePoint.steering_stage}</strong> · GBI{' '}
            <strong className="text-slate-900">
              {activePoint.gbi_score >= 0
                ? `+${activePoint.gbi_score.toFixed(4)}`
                : activePoint.gbi_score.toFixed(4)}
            </strong>{' '}
            · C/N <strong className="text-emerald-700">{activePoint.cn_ratio.toFixed(4)}</strong>
          </div>
        )}
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[560px] h-auto select-none cursor-crosshair"
          role="img"
          aria-label="폐루프 GBI 및 C/N율 다일 궤적 차트"
        >
          {/* C/N normal band 0.90 ~ 1.10 */}
          <rect
            x={padL}
            y={cnBandTop}
            width={plotW}
            height={Math.max(1, cnBandBottom - cnBandTop)}
            fill="rgba(16, 185, 129, 0.10)"
          />

          {/* GBI zero band -0.20 ~ +0.20 */}
          <rect
            x={padL}
            y={gbiBandTop}
            width={plotW}
            height={Math.max(1, gbiBandBottom - gbiBandTop)}
            fill="rgba(100, 116, 139, 0.06)"
          />

          {/* Horizontal grid lines for GBI */}
          {[-0.5, -0.2, 0.0, 0.2, 0.5].map((tick) => {
            const y = yGbi(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke={tick === 0 ? '#94a3b8' : '#e2e8f0'}
                  strokeWidth={tick === 0 ? 1.2 : 1}
                  strokeDasharray={tick === 0 ? '3 3' : undefined}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[10px] tabular-nums"
                >
                  {tick > 0 ? `+${tick.toFixed(2)}` : tick.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Right axis ticks for cn_ratio */}
          {[0.6, 0.9, 1.0, 1.1, 1.4].map((tick) => {
            const y = yCn(tick);
            return (
              <text
                key={tick}
                x={padL + plotW + 8}
                y={y + 3.5}
                textAnchor="start"
                className={`font-mono text-[10px] tabular-nums ${
                  tick >= 0.9 && tick <= 1.1 ? 'fill-emerald-700 font-medium' : 'fill-slate-400'
                }`}
              >
                {tick.toFixed(2)}
              </text>
            );
          })}

          {/* Axis titles */}
          <text x={padL} y={12} className="fill-slate-500 font-mono text-[10px]">
            GBI (-0.50~+0.50)
          </text>
          <text
            x={padL + plotW}
            y={12}
            textAnchor="end"
            className="fill-emerald-700 font-mono text-[10px]"
          >
            cn_ratio (0.90~1.10 정상)
          </text>

          {/* Lines */}
          {history.length > 1 && (
            <>
              <polyline
                fill="none"
                stroke="#059669"
                strokeWidth={2}
                strokeDasharray="5 4"
                points={cnPoints}
              />
              <polyline
                fill="none"
                stroke="#0f172a"
                strokeWidth={2.2}
                points={gbiPoints}
              />
            </>
          )}

          {/* Crosshair guide */}
          {hoverIdx !== null && history[hoverIdx] && (
            <line
              x1={xFor(hoverIdx)}
              y1={padT}
              x2={xFor(hoverIdx)}
              y2={padT + plotH}
              stroke="#94a3b8"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          )}

          {/* Points & X-axis labels */}
          {history.map((pt, i) => {
            const x = xFor(i);
            const yg = yGbi(pt.gbi_score);
            const yc = yCn(pt.cn_ratio);
            return (
              <g
                key={pt.day}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                {/* Invisible hit column */}
                <rect
                  x={x - 16}
                  y={padT}
                  width={32}
                  height={plotH + 22}
                  fill="transparent"
                />
                <circle
                  cx={x}
                  cy={yc}
                  r={hoverIdx === i ? 5 : 3.5}
                  fill="#059669"
                  stroke="#ffffff"
                  strokeWidth={1.2}
                />
                <circle
                  cx={x}
                  cy={yg}
                  r={hoverIdx === i ? 5.5 : 4}
                  fill={stageBadgeColor(pt.steering_stage)}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[10px] tabular-nums"
                >
                  D{pt.day}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
