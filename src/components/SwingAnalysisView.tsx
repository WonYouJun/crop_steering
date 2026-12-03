import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import {
  DEFAULT_SWING_CONFIG,
  WeeklySwingRow,
  evaluateSwingDashboard,
  generateSampleWeeklyData,
  parseWeeklyCsv,
  weeklyRowsToCsv,
} from '../engine/swingAnalysisEngine';

export const SwingAnalysisView: React.FC = () => {
  const [rows, setRows] = useState<WeeklySwingRow[]>(() =>
    generateSampleWeeklyData(32),
  );
  const [lagWeeks, setLagWeeks] = useState<number>(7);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dataSourceLabel, setDataSourceLabel] = useState<string>(
    '내장 32주 샘플 데이터',
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const result = useMemo(
    () => evaluateSwingDashboard(rows, DEFAULT_SWING_CONFIG, lagWeeks),
    [rows, lagWeeks],
  );

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseWeeklyCsv(String(reader.result ?? ''));
        setRows(parsed);
        setDataSourceLabel(file.name);
        setUploadError(null);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'CSV 파싱 중 오류가 발생했습니다.',
        );
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDownloadSampleCsv = () => {
    const csv = weeklyRowsToCsv(generateSampleWeeklyData(32));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_weekly_swing_data.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetSample = () => {
    setRows(generateSampleWeeklyData(32));
    setDataSourceLabel('내장 32주 샘플 데이터');
    setUploadError(null);
  };

  // SVG Chart 1: Swing Index (%) Bar Chart
  const barW = 740;
  const barH = 220;
  const bPadL = 48;
  const bPadR = 20;
  const bPadT = 20;
  const bPadB = 30;
  const bPlotW = barW - bPadL - bPadR;
  const bPlotH = barH - bPadT - bPadB;
  const swingVals = result.swing_df.map((d) => d.swing_index_pct);
  const maxSwingAbs = Math.max(30, ...swingVals.map((v) => Math.abs(v)));
  const yForSwing = (val: number) =>
    bPadT + ((maxSwingAbs - val) / (2 * maxSwingAbs)) * bPlotH;
  const zeroY = yForSwing(0);

  // SVG Chart 2: 52-Week Season Projection Line Chart
  const sW = 740;
  const sH = 220;
  const sPadL = 48;
  const sPadR = 20;
  const sPadT = 20;
  const sPadB = 30;
  const sPlotW = sW - sPadL - sPadR;
  const sPlotH = sH - sPadT - sPadB;
  const seasonPts = result.forecast.season_series;
  const maxYield = Math.max(2.2, ...seasonPts.map((p) => p.yield_kg_m2));
  const minYield = 0.4;
  const xForWeek = (w: number) =>
    sPadL + ((w - 1) / Math.max(1, 52 - 1)) * sPlotW;
  const yForYield = (y: number) =>
    sPadT + ((maxYield - y) / (maxYield - minYield)) * sPlotH;

  const actualPts = seasonPts.filter((p) => p.type === '실측');
  const forecastPts = seasonPts.filter((p) => p.type === '전망');
  const lastActual = actualPts[actualPts.length - 1];
  const forecastLinePts = lastActual ? [lastActual, ...forecastPts] : forecastPts;

  const activeBar =
    hoverIdx !== null && result.swing_df[hoverIdx]
      ? result.swing_df[hoverIdx]
      : result.swing_df[result.swing_df.length - 1];

  return (
    <div className="flex-1 min-w-0 space-y-5">
      {/* Toolbar: CSV Upload / Sample / Lag Selector */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            4.8.1 수확량 스윙 분석 &amp; 4.8.2 스윙 예측 · 52주 전망
          </h2>
          <div className="text-xs text-slate-500 mt-0.5">
            데이터 소스: <span className="font-mono text-slate-700">{dataSourceLabel}</span> ({rows.length}주)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span>상관 시차:</span>
            <select
              value={lagWeeks}
              onChange={(e) => setLagWeeks(Number(e.target.value))}
              className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            >
              <option value={6}>6주 전</option>
              <option value={7}>7주 전</option>
              <option value={8}>8주 전</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            CSV 업로드
            <input
              type="file"
              accept=".csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            샘플 CSV
          </button>

          <button
            type="button"
            onClick={handleResetSample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            샘플 복원
          </button>
        </div>
      </section>

      {uploadError && (
        <div className="border border-rose-200 bg-rose-50 text-rose-900 rounded-lg px-4 py-2.5 text-xs">
          CSV 로드 오류: {uploadError}
        </div>
      )}

      {/* 4-Column Swing KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>최근 주차 스윙 지수</span>
            <span className="font-mono">W{result.latest_week}</span>
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              Math.abs(result.latest_swing_pct) >= 20
                ? 'text-rose-700'
                : 'text-emerald-700'
            }`}
          >
            {result.latest_swing_pct >= 0
              ? `+${result.latest_swing_pct.toFixed(2)}%`
              : `${result.latest_swing_pct.toFixed(2)}%`}
          </div>
          <div className="mt-1.5 text-xs text-slate-600">{result.latest_status}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>최근 수확 vs 3주 이동평균</span>
            <span className="font-mono">kg/m²</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {result.latest_yield.toFixed(3)}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {result.latest_ma3w.toFixed(3)}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500">기준 임계 밴드 ±20.0%</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>3단 병목 진단 최우선</span>
            <span className="font-mono">6~8주 시차</span>
          </div>
          <div className="mt-1.5 text-sm font-semibold text-slate-900 leading-snug">
            {result.bottleneck.primary_bottleneck}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            1단계(FLI·T/R) → 2단계(단과중·Pn) → 3단계(RTR)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>52주 시즌 총 전망</span>
            <span className="font-mono">달성률 {result.forecast.attainment_pct}%</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {result.forecast.projected_total_kg_m2.toFixed(2)}{' '}
            <span className="text-xs font-normal text-slate-500">kg/m²</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            기수확 {result.forecast.ytd_yield_kg_m2} + 잔여{' '}
            {result.forecast.remaining_yield_kg_m2}
          </div>
        </div>
      </div>

      {/* Swing Index Chart & 3-Stage Bottleneck / Lag Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                4.8.1 주간 스윙 지수 추이 (최근 3주 이동평균 대비 ±20%)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                점선(±20%) 이탈 시 과잉 피크 또는 수확 급락 스윙 구간으로 판정합니다.
              </p>
            </div>
            {activeBar && (
              <span className="font-mono text-xs tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1">
                W{activeBar.week} · 스윙 {activeBar.swing_index_pct >= 0 ? `+${activeBar.swing_index_pct}%` : `${activeBar.swing_index_pct}%`} · {activeBar.yield_kg_m2} kg/m²
              </span>
            )}
          </div>

          <div className="mt-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${barW} ${barH}`}
              className="w-full min-w-[540px] h-auto select-none"
            >
              {/* ±20% band */}
              <rect
                x={bPadL}
                y={yForSwing(20)}
                width={bPlotW}
                height={Math.max(1, yForSwing(-20) - yForSwing(20))}
                fill="rgba(16, 185, 129, 0.08)"
              />
              {[-20, 0, 20].map((v) => (
                <g key={v}>
                  <line
                    x1={bPadL}
                    y1={yForSwing(v)}
                    x2={bPadL + bPlotW}
                    y2={yForSwing(v)}
                    stroke={v === 0 ? '#64748b' : v > 0 ? '#dc2626' : '#0284c7'}
                    strokeWidth={v === 0 ? 1.2 : 1}
                    strokeDasharray={v === 0 ? undefined : '4 3'}
                  />
                  <text
                    x={bPadL - 6}
                    y={yForSwing(v) + 3.5}
                    textAnchor="end"
                    className="fill-slate-500 font-mono text-[10px] tabular-nums"
                  >
                    {v > 0 ? `+${v}%` : `${v}%`}
                  </text>
                </g>
              ))}

              {result.swing_df.map((pt, i) => {
                const slotW = bPlotW / Math.max(1, result.swing_df.length);
                const w = Math.max(4, slotW * 0.65);
                const x = bPadL + i * slotW + (slotW - w) / 2;
                const yVal = yForSwing(pt.swing_index_pct);
                const top = Math.min(zeroY, yVal);
                const h = Math.max(2, Math.abs(zeroY - yVal));
                const fill =
                  pt.swing_index_pct >= 20
                    ? '#dc2626'
                    : pt.swing_index_pct <= -20
                      ? '#0284c7'
                      : '#0f172a';
                return (
                  <g
                    key={pt.week}
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                  >
                    <rect
                      x={x}
                      y={top}
                      width={w}
                      height={h}
                      rx={1.5}
                      fill={fill}
                      opacity={hoverIdx === i ? 1 : 0.85}
                    />
                    {(i % 4 === 0 || i === result.swing_df.length - 1) && (
                      <text
                        x={x + w / 2}
                        y={barH - 10}
                        textAnchor="middle"
                        className="fill-slate-500 font-mono text-[10px]"
                      >
                        W{pt.week}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* 3-Stage Bottleneck Diagnosis */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            3단 병목 진단 (1→2→3단계 순차 판정)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            6~8주 전 착과 결정 구간 및 당주 비대·광온도 균형을 순차 점검합니다.
          </p>
          <div className="mt-4 space-y-2.5">
            {result.bottleneck.stages.map((st) => (
              <div
                key={st.step}
                className={`border rounded-md p-3 flex items-start justify-between gap-3 ${
                  st.status === '병목'
                    ? 'border-amber-200 bg-amber-50/60'
                    : 'border-slate-200 bg-slate-50/40'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">{st.step}</div>
                  <div className="font-mono text-[11px] text-slate-600 mt-1">
                    {st.detail}
                  </div>
                </div>
                <span
                  className={`font-mono text-xs font-semibold shrink-0 ${
                    st.status === '병목' ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {st.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Time-Lag 3-Window Comparison & Pearson Correlation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            1~4주 / 5~7주 / 8주 선행 구간 환경·부하 대조
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">선행 시차 구간</th>
                  <th className="py-2 px-2 text-right font-medium">DLI</th>
                  <th className="py-2 px-2 text-right font-medium">T24</th>
                  <th className="py-2 px-2 text-right font-medium">과일부하</th>
                  <th className="py-2 px-2 text-right font-medium">Pn</th>
                  <th className="py-2 pl-2 text-right font-medium">T/R율</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {result.lag_windows.map((lw) => (
                  <tr key={lw.window} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-2 font-sans font-medium text-slate-900">
                      {lw.window}
                    </td>
                    <td className="py-2.5 px-2 text-right">{lw.dli_avg.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right">{lw.t24_avg.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right">{lw.fruit_load.toFixed(1)}</td>
                    <td className="py-2.5 px-2 text-right">{lw.pn_daily.toFixed(3)}</td>
                    <td className="py-2.5 pl-2 text-right">{lw.tr_index.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            스윙 지수(%) 대상 피어슨 상관분석 (r)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">지표</th>
                  <th className="py-2 px-2 text-right font-medium">당주 r</th>
                  <th className="py-2 px-2 text-right font-medium">{lagWeeks}주 시차 r</th>
                  <th className="py-2 pl-2 text-right font-medium">최대 |r|</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {result.correlations.map((c) => (
                  <tr key={c.variable} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-2 font-sans text-slate-800">
                      {c.label}{' '}
                      <span className="font-mono text-[11px] text-slate-400">
                        {c.variable}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right text-slate-600">
                      {c.r_concurrent >= 0 ? `+${c.r_concurrent.toFixed(3)}` : c.r_concurrent.toFixed(3)}
                    </td>
                    <td className="py-2 px-2 text-right font-semibold text-slate-900">
                      {c.r_lag >= 0 ? `+${c.r_lag.toFixed(3)}` : c.r_lag.toFixed(3)}
                    </td>
                    <td className="py-2 pl-2 text-right text-emerald-700 font-semibold">
                      {c.abs_max_r.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 4.8.2 Short-Term Forecast & 52-Week Season Projection */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              4.8.2 향후 2~3주 단기 스윙 위험 예측 및 잔여 시즌(52주) 전망
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              6~8주 전 착과·광량 선행 신호를 바탕으로 단기 스윙 위험과 52주차 누적 수확량을 전망합니다.
            </p>
          </div>
        </div>

        <div className="rounded-md border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <strong>스윙 완충 조향 안내:</strong> {result.forecast.buffering_guidance}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-5 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">예측 주차</th>
                  <th className="py-2 px-2 font-medium">선행 근거</th>
                  <th className="py-2 px-2 text-right font-medium">예상 수확</th>
                  <th className="py-2 px-2 text-right font-medium">예상 스윙</th>
                  <th className="py-2 pl-2 text-right font-medium">위험도</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {result.forecast.short_term.map((st) => (
                  <tr key={st.forecast_week}>
                    <td className="py-2.5 pr-2 font-semibold text-slate-900">
                      W{st.forecast_week}
                    </td>
                    <td className="py-2.5 px-2 text-slate-500">W{st.source_lag_week}</td>
                    <td className="py-2.5 px-2 text-right">
                      {st.predicted_yield_kg_m2.toFixed(3)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-semibold ${
                        Math.abs(st.predicted_swing_pct) >= 20
                          ? 'text-rose-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {st.predicted_swing_pct >= 0
                        ? `+${st.predicted_swing_pct.toFixed(2)}%`
                        : `${st.predicted_swing_pct.toFixed(2)}%`}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-sans text-slate-700">
                      {st.risk_level}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="xl:col-span-7 overflow-x-auto">
            <svg
              viewBox={`0 0 ${sW} ${sH}`}
              className="w-full min-w-[500px] h-auto select-none"
            >
              {[0.8, 1.2, 1.6, 2.0].map((tick) => (
                <g key={tick}>
                  <line
                    x1={sPadL}
                    y1={yForYield(tick)}
                    x2={sPadL + sPlotW}
                    y2={yForYield(tick)}
                    stroke="#e2e8f0"
                    strokeWidth={1}
                  />
                  <text
                    x={sPadL - 6}
                    y={yForYield(tick) + 3.5}
                    textAnchor="end"
                    className="fill-slate-400 font-mono text-[10px]"
                  >
                    {tick.toFixed(1)}
                  </text>
                </g>
              ))}
              {actualPts.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth={2.2}
                  points={actualPts
                    .map((p) => `${xForWeek(p.week).toFixed(1)},${yForYield(p.yield_kg_m2).toFixed(1)}`)
                    .join(' ')}
                />
              )}
              {forecastLinePts.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  points={forecastLinePts
                    .map((p) => `${xForWeek(p.week).toFixed(1)},${yForYield(p.yield_kg_m2).toFixed(1)}`)
                    .join(' ')}
                />
              )}
              {[1, 13, 26, 39, 52].map((wk) => (
                <text
                  key={wk}
                  x={xForWeek(wk)}
                  y={sH - 10}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[10px]"
                >
                  W{wk}
                </text>
              ))}
            </svg>
          </div>
        </div>
      </section>
    </div>
  );
};
