import React from 'react';
import {
  ExtendedTelemetryContext,
  SteeringEvaluationResult,
  SteeringInput,
} from '../engine/cropSteeringEngine';

interface DiagnosisViewProps {
  input: SteeringInput;
  ext: ExtendedTelemetryContext;
  evaluation: SteeringEvaluationResult;
}

export const DiagnosisView: React.FC<DiagnosisViewProps> = ({
  input,
  ext,
  evaluation,
}) => {
  const { scores, gbi_score } = evaluation;

  const stemDevPct =
    input.st_stem_diameter > 0
      ? ((input.stem_diameter - input.st_stem_diameter) / input.st_stem_diameter) * 100
      : 0;
  const transpDevPct =
    input.st_transpiration_daily > 0
      ? ((input.transpiration_daily - input.st_transpiration_daily) /
          input.st_transpiration_daily) *
        100
      : 0;

  const ratioBrackets = [
    { label: 'dev > +25%', score: '+0.50', note: '강한 영양 편향', match: (s: number) => s === 0.5 },
    { label: '+15% < dev <= +25%', score: '+0.25', note: '경미 영양 편향', match: (s: number) => s === 0.25 },
    { label: '-10% <= dev <= +15%', score: '0.00', note: '적정 균형 구간', match: (s: number) => s === 0.0 },
    { label: '-25% <= dev < -10%', score: '-0.25', note: '경미 생식 편향', match: (s: number) => s === -0.25 },
    { label: 'dev < -25%', score: '-0.50', note: '강한 생식 편향', match: (s: number) => s === -0.5 },
  ];

  const drybackBrackets = [
    { label: '< 5.0%', score: '+0.50', note: '과습 · 영양생장 편향', match: scores.gbi_dryback_score === 0.5 },
    { label: '5.0% ~ <10.0%', score: '+0.25', note: '야간 수분 유지', match: scores.gbi_dryback_score === 0.25 },
    { label: '10.0% ~ 15.0%', score: '0.00', note: '적정 드라이백 (10~14%)', match: scores.gbi_dryback_score === 0.0 },
    { label: '>15.0% ~ 20.0%', score: '-0.25', note: '경미 건조 · 생식 유도', match: scores.gbi_dryback_score === -0.25 },
    { label: '> 20.0%', score: '-0.50', note: '과건조 · 생식 편향', match: scores.gbi_dryback_score === -0.5 },
  ];

  const spadBrackets = [
    { label: '>= 51.0', score: '+0.50', note: '암녹색 · 질소 과잉', match: scores.gbi_spad_score === 0.5 },
    { label: '46.0 ~ <51.0', score: '+0.25', note: '질소 다량 · 영양 편향', match: scores.gbi_spad_score === 0.25 },
    { label: '40.0 ~ <46.0', score: '0.00', note: '적정 SPAD (40~45)', match: scores.gbi_spad_score === 0.0 },
    { label: '35.0 ~ <40.0', score: '-0.25', note: '연녹색 · 생식 편향', match: scores.gbi_spad_score === -0.25 },
    { label: '< 35.0', score: '-0.50', note: '황화 · 노화/초세 저하', match: scores.gbi_spad_score === -0.5 },
  ];

  const trussDistScore =
    input.truss_dist_cm > 20.0
      ? 0.5
      : input.truss_dist_cm >= 15.0
        ? 0.0
        : input.truss_dist_cm >= 14.0
          ? -0.25
          : -0.5;
  const postureMap: Record<string, number> = { UP: 0.25, FLAT: 0.0, CURL: -0.25 };
  const postureScore = postureMap[input.leaf_posture_code] ?? 0.0;

  return (
    <div className="flex-1 min-w-0 space-y-5">
      {/* Header Summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              4.2.1 생육 진단 시나리오 (형태·대사 통합 GBI 3단계 도출)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              1단계 비전 AI·주간 형태 계측(D, A, C)과 2단계 에너지 대사 센서(T, W)를 -0.50 ~ +0.50 점수로 환산한 뒤 가중합합니다.
            </p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] text-slate-400">gbi_score</div>
            <div className="text-2xl font-semibold text-slate-900">
              {gbi_score >= 0 ? `+${gbi_score.toFixed(4)}` : gbi_score.toFixed(4)}
            </div>
          </div>
        </div>

        {/* 3단계 Weighted Formula Strip */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
          {[
            { tag: '1단계 형태 · D (30%)', name: '줄기 직경', code: 'gbi_stem_score', val: scores.gbi_stem_score, w: 0.30 },
            { tag: '2단계 대사 · T (25%)', name: '일일 증산량', code: 'gbi_transp_score', val: scores.gbi_transp_score, w: 0.25 },
            { tag: '2단계 대사 · W (25%)', name: '야간 드라이백', code: 'gbi_dryback_score', val: scores.gbi_dryback_score, w: 0.25 },
            { tag: '1단계 형태 · A (10%)', name: '화방·엽자세', code: 'gbi_truss_leaf_score', val: scores.gbi_truss_leaf_score, w: 0.10 },
            { tag: '1단계 형태 · C (10%)', name: '엽색 SPAD', code: 'gbi_spad_score', val: scores.gbi_spad_score, w: 0.10 },
          ].map((c) => (
            <div key={c.code} className="border border-slate-200 rounded-md p-3 bg-slate-50/60">
              <div className="text-[11px] text-slate-500">{c.tag}</div>
              <div className="text-xs font-semibold text-slate-900 mt-0.5">{c.name}</div>
              <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-base font-semibold text-slate-900">
                  {c.val >= 0 ? `+${c.val.toFixed(2)}` : c.val.toFixed(2)}
                </span>
                <span className="text-[11px] text-slate-500">
                  기여 {(c.val * c.w).toFixed(4)}
                </span>
              </div>
              <div className="mt-1 font-mono text-[10px] text-slate-400 truncate">{c.code}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Rubric Tables Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* D & T Ratio Deviation Rubric */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            _score_ratio_deviation(actual, target) · 줄기 D &amp; 증산 T
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-500 font-mono tabular-nums">
            <span>
              D 편차: {stemDevPct >= 0 ? `+${stemDevPct.toFixed(1)}%` : `${stemDevPct.toFixed(1)}%`} ({input.stem_diameter}/{input.st_stem_diameter}mm)
            </span>
            <span>
              T 편차: {transpDevPct >= 0 ? `+${transpDevPct.toFixed(1)}%` : `${transpDevPct.toFixed(1)}%`} ({input.transpiration_daily}/{input.st_transpiration_daily}L)
            </span>
          </div>
          <table className="w-full mt-3 text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left font-medium">편차율 구간</th>
                <th className="py-2 text-right font-medium">점수</th>
                <th className="py-2 pl-4 text-left font-medium">판정</th>
                <th className="py-2 text-right font-medium">현재 활성</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {ratioBrackets.map((b) => {
                const hitD = b.match(scores.gbi_stem_score);
                const hitT = b.match(scores.gbi_transp_score);
                return (
                  <tr
                    key={b.label}
                    className={hitD || hitT ? 'bg-emerald-50/70' : undefined}
                  >
                    <td className="py-2 text-slate-800">{b.label}</td>
                    <td className="py-2 text-right font-semibold text-slate-900">{b.score}</td>
                    <td className="py-2 pl-4 font-sans text-slate-600">{b.note}</td>
                    <td className="py-2 text-right text-emerald-700 font-semibold">
                      {[hitD ? 'D' : '', hitT ? 'T' : ''].filter(Boolean).join(', ') || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* W Night Dryback Rubric */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            _score_dryback(night_dryback_pct) · 야간 드라이백 W
          </h3>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            실측 night_dryback_pct = {input.night_dryback_pct.toFixed(1)}% (기준 {input.st_night_dryback_pct.toFixed(1)}% · 적정 10~14%)
          </div>
          <table className="w-full mt-3 text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left font-medium">야간 감모율 (%)</th>
                <th className="py-2 text-right font-medium">점수</th>
                <th className="py-2 pl-4 text-left font-medium">판정</th>
                <th className="py-2 text-right font-medium">현재</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {drybackBrackets.map((b) => (
                <tr key={b.label} className={b.match ? 'bg-emerald-50/70' : undefined}>
                  <td className="py-2 text-slate-800">{b.label}</td>
                  <td className="py-2 text-right font-semibold text-slate-900">{b.score}</td>
                  <td className="py-2 pl-4 font-sans text-slate-600">{b.note}</td>
                  <td className="py-2 text-right text-emerald-700 font-semibold">
                    {b.match ? 'ACTIVE' : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* A Truss & Leaf Posture Rubric */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            _score_truss_and_leaf(truss_dist_cm, leaf_posture_code) · A
          </h3>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            화방거리 {input.truss_dist_cm.toFixed(1)}cm ({trussDistScore >= 0 ? `+${trussDistScore.toFixed(2)}` : trussDistScore.toFixed(2)}) · 엽자세 {input.leaf_posture_code} ({postureScore >= 0 ? `+${postureScore.toFixed(2)}` : postureScore.toFixed(2)}) → 평균 {scores.gbi_truss_leaf_score.toFixed(4)}
          </div>
          <div className="grid grid-cols-2 gap-4 mt-3 text-xs">
            <div className="border border-slate-200 rounded p-3">
              <div className="font-semibold text-slate-800 mb-2">화방 거리 (truss_dist_cm)</div>
              <ul className="space-y-1.5 font-mono tabular-nums text-slate-600">
                <li className={input.truss_dist_cm > 20 ? 'text-emerald-700 font-semibold' : ''}>
                  &gt; 20.0 cm : +0.50 (도장)
                </li>
                <li
                  className={
                    input.truss_dist_cm >= 15 && input.truss_dist_cm <= 20
                      ? 'text-emerald-700 font-semibold'
                      : ''
                  }
                >
                  15.0 ~ 20.0 cm : 0.00 (적정)
                </li>
                <li
                  className={
                    input.truss_dist_cm >= 14 && input.truss_dist_cm < 15
                      ? 'text-emerald-700 font-semibold'
                      : ''
                  }
                >
                  14.0 ~ &lt;15.0 cm : -0.25
                </li>
                <li className={input.truss_dist_cm < 14 ? 'text-emerald-700 font-semibold' : ''}>
                  &lt; 14.0 cm : -0.50 (정단 착화)
                </li>
              </ul>
            </div>
            <div className="border border-slate-200 rounded p-3">
              <div className="font-semibold text-slate-800 mb-2">상부 엽자세 (leaf_posture_code)</div>
              <ul className="space-y-1.5 font-mono tabular-nums text-slate-600">
                <li className={input.leaf_posture_code === 'UP' ? 'text-emerald-700 font-semibold' : ''}>
                  UP (상향 직립) : +0.25
                </li>
                <li className={input.leaf_posture_code === 'FLAT' ? 'text-emerald-700 font-semibold' : ''}>
                  FLAT (수평 전개) : 0.00
                </li>
                <li className={input.leaf_posture_code === 'CURL' ? 'text-emerald-700 font-semibold' : ''}>
                  CURL (하향 잎말림) : -0.25
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-3 text-[11px] text-slate-500">
            기준 목표: <span className="font-mono">st_truss_dist_cm={ext.st_truss_dist_cm}cm</span> ·{' '}
            <span className="font-mono">st_leaf_posture_code={ext.st_leaf_posture_code}</span>
          </div>
        </div>

        {/* C SPAD Rubric */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            _score_spad(leaf_spad) · 엽색/질소 상태 C
          </h3>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            실측 leaf_spad = {input.leaf_spad.toFixed(1)} (기준 st_leaf_spad = {ext.st_leaf_spad.toFixed(1)})
          </div>
          <table className="w-full mt-3 text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left font-medium">SPAD 구간</th>
                <th className="py-2 text-right font-medium">점수</th>
                <th className="py-2 pl-4 text-left font-medium">판정</th>
                <th className="py-2 text-right font-medium">현재</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {spadBrackets.map((b) => (
                <tr key={b.label} className={b.match ? 'bg-emerald-50/70' : undefined}>
                  <td className="py-2 text-slate-800">{b.label}</td>
                  <td className="py-2 text-right font-semibold text-slate-900">{b.score}</td>
                  <td className="py-2 pl-4 font-sans text-slate-600">{b.note}</td>
                  <td className="py-2 text-right text-emerald-700 font-semibold">
                    {b.match ? 'ACTIVE' : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
