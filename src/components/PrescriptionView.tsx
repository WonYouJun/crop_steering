import React from 'react';
import {
  ExtendedTelemetryContext,
  LIFE_CYCLE_9S,
  SteeringEvaluationResult,
  SteeringInput,
  TIME_PERIOD_9P,
} from '../engine/cropSteeringEngine';

interface PrescriptionViewProps {
  input: SteeringInput;
  ext: ExtendedTelemetryContext;
  evaluation: SteeringEvaluationResult;
  onSelectSpCoordinate: (sIdx: number, pIdx: number) => void;
}

export const PrescriptionView: React.FC<PrescriptionViewProps> = ({
  input,
  ext,
  evaluation,
  onSelectSpCoordinate,
}) => {
  const prescriptionRules = [
    {
      stage: 'STANDBY',
      condition: '|gbi_score| < 0.20 (또는 C/N 정상 복귀 종료)',
      tDayNight: '표준 9S-9P 유지',
      vwc: '표준 st_vwc 유지',
      dryback: '표준 st_night_dryback_pct',
      ec: '표준 st_feed_ec',
      screen2: '표준 st_screen2_pct',
    },
    {
      stage: 'GEN_1',
      condition: 'gbi_score >= +0.20 (경미 영양 편향)',
      tDayNight: '기준 st_t_day / st_t_night',
      vwc: 'max(55.0, st_vwc - 3.0)',
      dryback: 'max(st_night_dryback_pct, 12.0)',
      ec: 'st_feed_ec + 0.1',
      screen2: '기준 st_screen2_pct',
    },
    {
      stage: 'GEN_2',
      condition: 'gbi_score >= +0.40 (과번무 경보)',
      tDayNight: '야간 min(st_t_night, 14.0)',
      vwc: '60.0 % 고정',
      dryback: '13.5 % 고정',
      ec: 'st_feed_ec + 0.6',
      screen2: '기준 st_screen2_pct',
    },
    {
      stage: 'VEG_1',
      condition: 'gbi_score <= -0.20 또는 가드레일(CWSI/TR)',
      tDayNight: '야간 max(st_t_night, 16.5)',
      vwc: 'min(75.0, max(st_vwc, 68.0))',
      dryback: '6.0 % 고정',
      ec: 'max(1.0, st_feed_ec - 0.2)',
      screen2: 'max(st_screen2_pct, 20.0)',
    },
    {
      stage: 'VEG_2',
      condition: 'gbi_score <= -0.40 (초세 왜화 경보)',
      tDayNight: '주간 24.0 / 야간 17.5',
      vwc: '72.0 % 고정',
      dryback: '4.5 % 고정',
      ec: 'max(1.0, st_feed_ec - 0.4)',
      screen2: 'max(st_screen2_pct, 30.0)',
    },
  ];

  return (
    <div className="flex-1 min-w-0 space-y-5">
      {/* 9S-9P S-P Coordinate Matrix Selector */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              4.2.2 9S-9P S-P 좌표 및 표준 레시피 매트릭스
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              생애주기(9S) × 시간대(9P) 좌표를 선택하면 해당 구간의 표준 레시피(st_*)가 엔진 입력에 반영됩니다.
            </p>
          </div>
          <div className="font-mono text-xs text-slate-700 bg-slate-100 px-3 py-1.5 rounded">
            선택 좌표: <strong>S{ext.s_stage_idx}</strong> × <strong>P{ext.p_period_idx}</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mt-4">
          {/* 9S selector */}
          <div>
            <div className="text-xs font-semibold text-slate-800 mb-2">
              생애주기 단계 (9S)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {LIFE_CYCLE_9S.map((s) => {
                const active = ext.s_stage_idx === s.idx;
                return (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => onSelectSpCoordinate(s.idx, ext.p_period_idx)}
                    className={`text-left p-2.5 rounded-md border transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-xs font-semibold">
                      <span>{s.code}</span>
                      <span className="text-[11px] text-slate-500">
                        EC {s.st_feed_ec} · VWC {s.st_vwc}%
                      </span>
                    </div>
                    <div className="text-xs mt-0.5 truncate">{s.name}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 9P selector */}
          <div>
            <div className="text-xs font-semibold text-slate-800 mb-2">
              하루 시간대 구간 (9P)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {TIME_PERIOD_9P.map((p) => {
                const active = ext.p_period_idx === p.idx;
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => onSelectSpCoordinate(ext.s_stage_idx, p.idx)}
                    className={`text-left p-2.5 rounded-md border transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-xs font-semibold">
                      <span>{p.code}</span>
                      <span className="text-[11px] text-slate-500">{p.window}</span>
                    </div>
                    <div className="text-xs mt-0.5 truncate">{p.name}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5-Lever Prescription Rules Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              단계별 5대 조향 레버 처방 수식표 (crop_steering_engine.py 원형 로직)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              현재 판정된 단계({evaluation.steering_stage}) 행이 강조 표시됩니다.
            </p>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">steering_stage</th>
                <th className="py-2 px-3 font-medium">진입 조건</th>
                <th className="py-2 px-3 font-medium">1) DIF (st_t_day/night)</th>
                <th className="py-2 px-3 font-medium">2) st_vwc</th>
                <th className="py-2 px-3 font-medium">3) st_night_dryback_pct</th>
                <th className="py-2 px-3 font-medium">4) st_feed_ec</th>
                <th className="py-2 pl-3 font-medium">5) st_screen2_pct</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {prescriptionRules.map((r) => {
                const isCurrent = evaluation.steering_stage === r.stage;
                return (
                  <tr
                    key={r.stage}
                    className={isCurrent ? 'bg-emerald-50/70 text-slate-900 font-medium' : 'text-slate-600'}
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{r.stage}</td>
                    <td className="py-2.5 px-3 font-sans">{r.condition}</td>
                    <td className="py-2.5 px-3">{r.tDayNight}</td>
                    <td className="py-2.5 px-3">{r.vwc}</td>
                    <td className="py-2.5 px-3">{r.dryback}</td>
                    <td className="py-2.5 px-3">{r.ec}</td>
                    <td className="py-2.5 pl-3">{r.screen2}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Safety Guardrails Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900">
          안전 가드레일 및 오버라이드 인터락 현황
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mt-3 text-xs">
          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="font-mono text-[11px] text-slate-400">cwsi &gt;= 0.60</div>
            <div className="font-semibold text-slate-900 mt-0.5">수분 스트레스 인터락</div>
            <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-slate-900">
              {input.cwsi.toFixed(2)}
            </div>
            <div className="mt-1 text-[11px] text-slate-600">
              {input.cwsi >= 0.60 ? '발동: VEG_1 강제 전환' : '정상 (임계 0.60 미만)'}
            </div>
          </div>

          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="font-mono text-[11px] text-slate-400">tr_index &gt;= 2.50</div>
            <div className="font-semibold text-slate-900 mt-0.5">T/R 비율 (증산/근권비)</div>
            <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-slate-900">
              {input.tr_index.toFixed(2)} (ratio {ext.tr_ratio.toFixed(2)})
            </div>
            <div className="mt-1 text-[11px] text-slate-600">
              {input.tr_index >= 2.50 ? '발동: VEG_1 강제 전환' : '정상 (임계 2.50 미만)'}
            </div>
          </div>

          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="font-mono text-[11px] text-slate-400">dli_daily vs dli_cutoff</div>
            <div className="font-semibold text-slate-900 mt-0.5">DLI 컷오프 &amp; Dynamic LSP</div>
            <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-slate-900">
              {ext.dli_daily.toFixed(1)} / {ext.dli_cutoff.toFixed(1)} mol
            </div>
            <div className="mt-1 text-[11px] text-slate-600">
              Dynamic LSP: {ext.dynamic_lsp_active ? '활성 (광량 연동 목표 보정)' : '대기'}
            </div>
          </div>

          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="font-mono text-[11px] text-slate-400">t_leaf vs t_day</div>
            <div className="font-semibold text-slate-900 mt-0.5">적외선 엽온 모니터링</div>
            <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-slate-900">
              {ext.t_leaf.toFixed(1)} °C
            </div>
            <div className="mt-1 text-[11px] text-slate-600">
              기온 대비 Δ{(ext.t_leaf - ext.t_day) >= 0 ? `+${(ext.t_leaf - ext.t_day).toFixed(1)}` : (ext.t_leaf - ext.t_day).toFixed(1)} °C
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
