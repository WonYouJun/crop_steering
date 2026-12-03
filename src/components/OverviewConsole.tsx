import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Pause,
  RotateCcw,
  ShieldAlert,
  StepForward,
} from 'lucide-react';
import {
  ExtendedTelemetryContext,
  SimulationStepRecord,
  SteeringEvaluationResult,
  SteeringInput,
} from '../engine/cropSteeringEngine';
import { RadarChart } from './RadarChart';
import { TrajectoryChart } from './TrajectoryChart';

interface OverviewConsoleProps {
  input: SteeringInput;
  ext: ExtendedTelemetryContext;
  evaluation: SteeringEvaluationResult;
  history: SimulationStepRecord[];
  isAutoPlaying: boolean;
  onStepDay: () => void;
  onToggleAutoPlay: () => void;
  onResetHistory: () => void;
}

export const OverviewConsole: React.FC<OverviewConsoleProps> = ({
  input,
  ext,
  evaluation,
  history,
  isAutoPlaying,
  onStepDay,
  onToggleAutoPlay,
  onResetHistory,
}) => {
  const { scores, gbi_score, cn_ratio, steering_stage, steering_active, reason, levers } =
    evaluation;

  // Bipolar bar position: -0.50 -> 0%, 0.0 -> 50%, +0.50 -> 100%
  const gbiPct = Math.max(0, Math.min(100, ((gbi_score + 0.5) / 1.0) * 100));
  // C/N bar position: 0.60 -> 0%, 1.00 -> 50%, 1.40 -> 100%
  const cnPct = Math.max(0, Math.min(100, ((cn_ratio - 0.6) / 0.8) * 100));

  const dliCutoffTriggered = ext.dli_daily < ext.dli_cutoff;
  const leafHeatAlert = ext.t_leaf - ext.t_day >= 1.5;

  const leverRows = [
    {
      name: '1) 주야간 온도차 (DIF)',
      codes: 'dif_temp / st_dif_temp',
      actual: `${ext.dif_temp.toFixed(2)} °C (${ext.t_day.toFixed(1)}/${ext.t_night.toFixed(1)})`,
      baseline: `${(input.st_t_day - input.st_t_night).toFixed(2)} °C (${input.st_t_day.toFixed(1)}/${input.st_t_night.toFixed(1)})`,
      target: `${levers.st_dif_temp.toFixed(2)} °C (${levers.st_t_day.toFixed(1)}/${levers.st_t_night.toFixed(1)})`,
      changed:
        levers.st_t_day !== input.st_t_day || levers.st_t_night !== input.st_t_night,
    },
    {
      name: '2) 배지 함수율 (WC)',
      codes: 'vwc / st_vwc',
      actual: `${ext.vwc.toFixed(1)} %`,
      baseline: `${input.st_vwc.toFixed(1)} %`,
      target: `${levers.st_vwc.toFixed(1)} %`,
      changed: levers.st_vwc !== input.st_vwc,
    },
    {
      name: '3) 야간 드라이백',
      codes: 'night_dryback_pct / st_night_dryback_pct',
      actual: `${input.night_dryback_pct.toFixed(1)} %`,
      baseline: `${input.st_night_dryback_pct.toFixed(1)} %`,
      target: `${levers.st_night_dryback_pct.toFixed(1)} %`,
      changed: levers.st_night_dryback_pct !== input.st_night_dryback_pct,
    },
    {
      name: '4) 급액 농도 (EC)',
      codes: 'feed_ec / st_feed_ec · drain_ec',
      actual: `${ext.feed_ec.toFixed(2)} dS/m (배액 ${ext.drain_ec.toFixed(2)})`,
      baseline: `${input.st_feed_ec.toFixed(2)} dS/m`,
      target: `${levers.st_feed_ec.toFixed(2)} dS/m`,
      changed: levers.st_feed_ec !== input.st_feed_ec,
    },
    {
      name: '5) 산광·차광 스크린 & RTR',
      codes: 'screen1_pct · screen2_pct · rtr',
      actual: `S1 ${ext.screen1_pct}% · S2 ${ext.screen2_pct}% · RTR ${ext.rtr.toFixed(2)}`,
      baseline: `S1 ${input.st_screen1_pct}% · S2 ${input.st_screen2_pct}% · st_rtr ${ext.st_rtr.toFixed(2)}`,
      target: `S1 ${levers.st_screen1_pct}% · S2 ${levers.st_screen2_pct}%`,
      changed: levers.st_screen2_pct !== input.st_screen2_pct,
    },
  ];

  // Termination gate statuses
  const gate1Cn = evaluation.cn_balanced;
  const gate2Gbi = Math.abs(gbi_score) < 0.2;
  const gate3Safety = !evaluation.stress_override;
  const allGatesMet = gate1Cn && gate2Gbi && gate3Safety;

  return (
    <div className="flex-1 min-w-0 space-y-5">
      {/* Row 1: 4-Column KPI & Alert Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: GBI Score */}
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>통합 생육 균형 지수</span>
            <span className="font-mono">gbi_score</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                gbi_score >= 0.2
                  ? 'text-amber-700'
                  : gbi_score <= -0.2
                    ? 'text-sky-700'
                    : 'text-emerald-700'
              }`}
            >
              {gbi_score >= 0 ? `+${gbi_score.toFixed(4)}` : gbi_score.toFixed(4)}
            </span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              st: {evaluation.st_gbi_score.toFixed(2)}
            </span>
          </div>
          <div className="mt-3">
            <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="absolute top-0 bottom-0 bg-emerald-500/20"
                style={{ left: '30%', width: '40%' }}
              />
              <div
                className="absolute top-0 bottom-0 w-px bg-slate-400"
                style={{ left: '50%' }}
              />
              <div
                className={`absolute top-0 bottom-0 w-2 rounded-full -ml-1 ${
                  gbi_score >= 0.2
                    ? 'bg-amber-600'
                    : gbi_score <= -0.2
                      ? 'bg-sky-600'
                      : 'bg-emerald-600'
                }`}
                style={{ left: `${gbiPct}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
              <span>-0.50 생식</span>
              <span>0.00</span>
              <span>+0.50 영양</span>
            </div>
          </div>
        </div>

        {/* KPI 2: Normalized C/N Ratio */}
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>정규화 C/N 지수</span>
            <span className="font-mono">cn_ratio</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                evaluation.cn_balanced ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {cn_ratio.toFixed(4)}
            </span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              st: {evaluation.st_cn_ratio.toFixed(2)}
            </span>
          </div>
          <div className="mt-3">
            <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
              {/* Normal band 0.90~1.10 within 0.60~1.40 -> left 37.5%, width 25% */}
              <div
                className="absolute top-0 bottom-0 bg-emerald-500/25"
                style={{ left: '37.5%', width: '25%' }}
              />
              <div
                className={`absolute top-0 bottom-0 w-2 rounded-full -ml-1 ${
                  evaluation.cn_balanced ? 'bg-emerald-600' : 'bg-amber-600'
                }`}
                style={{ left: `${cnPct}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
              <span>0.60</span>
              <span className="text-emerald-700">0.90~1.10 정상</span>
              <span>1.40</span>
            </div>
          </div>
        </div>

        {/* KPI 3: Steering Stage & Active Flag */}
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>자율 조향 단계</span>
            <span className="font-mono">steering_stage</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span
              className={`font-mono text-2xl font-semibold tracking-tight ${
                evaluation.stage_alert_severity === 'critical'
                  ? 'text-rose-700'
                  : evaluation.stage_alert_severity === 'warning'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {steering_stage}
            </span>
            <span className="font-mono text-xs text-slate-600 tabular-nums">
              active={steering_active}
            </span>
          </div>
          <div className="mt-2.5 text-xs font-medium text-slate-700 leading-snug">
            {evaluation.stage_alert_label}
          </div>
        </div>

        {/* KPI 4: Safety Guardrails */}
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>안전 가드레일 인터락</span>
            <span className="font-mono">cwsi · tr_index</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span
              className={`font-mono text-xl font-semibold tabular-nums ${
                evaluation.stress_override ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {evaluation.stress_override ? 'INTERLOCK' : 'NOMINAL'}
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              CWSI {input.cwsi.toFixed(2)} / TR {input.tr_index.toFixed(2)}
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600">
            {evaluation.stress_override ? (
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span className="truncate">
              {evaluation.stress_override
                ? 'CWSI>=0.60 또는 TR>=2.50 강제 완화'
                : `엽온 ${ext.t_leaf.toFixed(1)}°C · DLI ${ext.dli_daily.toFixed(1)} mol`}
            </span>
          </div>
        </div>
      </div>

      {/* Decision Reason & Alert Banner */}
      <div
        className={`border rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
          evaluation.stress_override || evaluation.stage_alert_severity === 'critical'
            ? 'bg-rose-50/70 border-rose-200 text-rose-950'
            : evaluation.stage_alert_severity === 'warning'
              ? 'bg-amber-50/70 border-amber-200 text-amber-950'
              : 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          {evaluation.stage_alert_severity === 'nominal' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle
              className={`w-4 h-4 mt-0.5 shrink-0 ${
                evaluation.stage_alert_severity === 'critical'
                  ? 'text-rose-700'
                  : 'text-amber-700'
              }`}
            />
          )}
          <div className="text-xs leading-relaxed">
            <span className="font-semibold">판단 사유:</span> {reason}
            {(dliCutoffTriggered || leafHeatAlert) && (
              <span className="ml-2 text-slate-700">
                (보조 주의:{' '}
                {dliCutoffTriggered ? `DLI ${ext.dli_daily} < 컷오프 ${ext.dli_cutoff}` : ''}
                {dliCutoffTriggered && leafHeatAlert ? ' · ' : ''}
                {leafHeatAlert ? `적외선 엽온 상승 Δ+${(ext.t_leaf - ext.t_day).toFixed(1)}°C` : ''}
                )
              </span>
            )}
          </div>
        </div>
        <div className="font-mono text-xs tabular-nums text-slate-600 shrink-0">
          S{ext.s_stage_idx}·P{ext.p_period_idx} · current_stage={input.current_stage} →{' '}
          <strong className="text-slate-900">{steering_stage}</strong>
        </div>
      </div>

      {/* Row 2: 2-Column Diagnostic Radar & 5-Lever Prescription Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: 5-Axis Radar & Weighted GBI Equation */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  4.2.1 형태·대사 통합 GBI 진단
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  0.30·D + 0.25·T + 0.25·W + 0.10·A + 0.10·C
                </p>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                {gbi_score >= 0 ? `+${gbi_score.toFixed(4)}` : gbi_score.toFixed(4)}
              </span>
            </div>

            <div className="my-4">
              <RadarChart scores={scores} gbiScore={gbi_score} />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-1.5">
            {[
              { code: 'gbi_stem_score (D × 0.30)', val: scores.gbi_stem_score, w: 0.3 },
              { code: 'gbi_transp_score (T × 0.25)', val: scores.gbi_transp_score, w: 0.25 },
              { code: 'gbi_dryback_score (W × 0.25)', val: scores.gbi_dryback_score, w: 0.25 },
              { code: 'gbi_truss_leaf_score (A × 0.10)', val: scores.gbi_truss_leaf_score, w: 0.1 },
              { code: 'gbi_spad_score (C × 0.10)', val: scores.gbi_spad_score, w: 0.1 },
            ].map((item) => (
              <div
                key={item.code}
                className="flex items-center justify-between text-xs font-mono tabular-nums"
              >
                <span className="text-slate-600">{item.code}</span>
                <span className="text-slate-900">
                  {item.val >= 0 ? `+${item.val.toFixed(2)}` : item.val.toFixed(2)} →{' '}
                  <strong>{(item.val * item.w).toFixed(4)}</strong>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Right: 4.2.2 5-Lever Prescription Matrix */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  4.2.2 5대 조향 레버 자율 처방 목표 (C/N율 재배치)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  9S-9P 표준 레시피(기준) 대비 자율 조향 목표(st_*) 산출
                </p>
              </div>
              <span className="font-mono text-xs text-slate-600">
                stage: <strong className="text-slate-900">{steering_stage}</strong>
              </span>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 pr-3 font-medium">조향 레버 / 변수코드</th>
                    <th className="py-2 px-3 font-medium text-right">실측값</th>
                    <th className="py-2 px-3 font-medium text-right">9S-9P 기준</th>
                    <th className="py-2 pl-3 font-medium text-right">자율 처방 목표</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {leverRows.map((row) => (
                    <tr key={row.name} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{row.name}</div>
                        <div className="font-mono text-[11px] text-slate-400">{row.codes}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {row.actual}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {row.baseline}
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-mono tabular-nums font-semibold ${
                          row.changed ? 'text-emerald-700' : 'text-slate-800'
                        }`}
                      >
                        {row.target}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <span>
                <strong className="text-slate-800">생리적 기작:</strong>{' '}
                {steering_stage.startsWith('GEN')
                  ? '야간 온도 하향·함수율 억제·드라이백 확대·급액 EC 상향으로 탄소 동화산물의 생식기관(화방·과실) 전류 및 C/N율 균형 유도'
                  : steering_stage.startsWith('VEG')
                    ? '야간 온도 보온·배지 함수율 상향·드라이백 축소·급액 EC 하향·2차 산광 스크린 전개로 수분·질소 흡수 회복 및 초세 보강'
                    : '표준 9S-9P 레시피를 유지하며 영양·생식 생장 균형 감시'}
              </span>
            </div>
            <div className="rounded bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
              <strong className="text-slate-800">해석 구분 안내:</strong>{' '}
              <span className="font-mono">n_supply_daily</span>(관수량·급액 EC 기반 질소 유입 지수)와{' '}
              <span className="font-mono">cn_ratio</span>는 조향 제어용 정규화 지수이며, 식물체 조직 분석을 통한 실제 화학적 C/N율(탄질율)과 구분하여 해석합니다.
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Closed-Loop C/N Trajectory & 3-Gate Termination Judgment */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              4.2.3 C/N율 추적 · 폐루프 시뮬레이션 및 종료 판정
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              처방된 5대 레버 적용 후 일자별 GBI 및 C/N율 수렴 경로와 STANDBY 복귀 조건을 종합 판정합니다.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onStepDay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <StepForward className="w-3.5 h-3.5" />
              1일 스텝 진행
            </button>
            <button
              type="button"
              onClick={onToggleAutoPlay}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                isAutoPlaying
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {isAutoPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  자동 일시정지
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  자동 수렴 주행
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onResetHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              궤적 초기화
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 mt-4 items-start">
          <div className="xl:col-span-8">
            <TrajectoryChart history={history} />
          </div>

          {/* 3-Gate Termination Checklist */}
          <div className="xl:col-span-4 border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                조향 종료 판정 3대 게이트
              </h3>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  allGatesMet ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {allGatesMet ? '종료 조건 충족' : '조향 유지/진행'}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200/70">
                <div>
                  <div className="font-medium text-slate-800">1) C/N 지수 정상 밴드 복귀</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    0.90 &lt;= cn_ratio({cn_ratio.toFixed(4)}) &lt;= 1.10
                  </div>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold shrink-0 ${
                    gate1Cn ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {gate1Cn ? 'PASS' : 'HOLD'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200/70">
                <div>
                  <div className="font-medium text-slate-800">2) GBI 생육 추세 안정화</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    |gbi_score({gbi_score.toFixed(4)})| &lt; 0.20
                  </div>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold shrink-0 ${
                    gate2Gbi ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {gate2Gbi ? 'PASS' : 'HOLD'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-800">3) 환경·근권 스트레스 회복</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    cwsi({input.cwsi.toFixed(2)}) &lt; 0.60 &amp; tr_index({input.tr_index.toFixed(2)}) &lt; 2.50
                  </div>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold shrink-0 ${
                    gate3Safety ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {gate3Safety ? 'PASS' : 'LOCK'}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
              단일 지표 도달만으로 중단하지 않으며, 위 3개 게이트를 동시에 만족하고 이전 단계가 STANDBY가 아닐 때{' '}
              <span className="font-mono text-slate-700">steering_stage = STANDBY</span>로 복귀합니다.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
