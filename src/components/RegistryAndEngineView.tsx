import React, { useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import {
  ExtendedTelemetryContext,
  PYTHON_ENGINE_SOURCE,
  STANDARD_VARIABLE_REGISTRY,
  SteeringEvaluationResult,
  SteeringInput,
} from '../engine/cropSteeringEngine';

interface RegistryAndEngineViewProps {
  input: SteeringInput;
  ext: ExtendedTelemetryContext;
  evaluation: SteeringEvaluationResult;
}

export const RegistryAndEngineView: React.FC<RegistryAndEngineViewProps> = ({
  input,
  ext,
  evaluation,
}) => {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [copiedPy, setCopiedPy] = useState(false);

  const liveValueMap = useMemo<Record<string, { actual: string; target: string }>>(
    () => ({
      gbi_score: {
        actual: evaluation.gbi_score.toFixed(4),
        target: evaluation.st_gbi_score.toFixed(2),
      },
      stem_diameter: {
        actual: input.stem_diameter.toFixed(2),
        target: input.st_stem_diameter.toFixed(2),
      },
      gbi_stem_score: {
        actual: evaluation.scores.gbi_stem_score.toFixed(2),
        target: '—',
      },
      truss_dist_cm: {
        actual: input.truss_dist_cm.toFixed(1),
        target: ext.st_truss_dist_cm.toFixed(1),
      },
      leaf_posture_code: {
        actual: input.leaf_posture_code,
        target: ext.st_leaf_posture_code,
      },
      gbi_truss_leaf_score: {
        actual: evaluation.scores.gbi_truss_leaf_score.toFixed(4),
        target: '—',
      },
      leaf_spad: {
        actual: input.leaf_spad.toFixed(1),
        target: ext.st_leaf_spad.toFixed(1),
      },
      gbi_spad_score: {
        actual: evaluation.scores.gbi_spad_score.toFixed(2),
        target: '—',
      },
      transpiration_daily: {
        actual: input.transpiration_daily.toFixed(2),
        target: input.st_transpiration_daily.toFixed(2),
      },
      gbi_transp_score: {
        actual: evaluation.scores.gbi_transp_score.toFixed(2),
        target: '—',
      },
      night_dryback_pct: {
        actual: input.night_dryback_pct.toFixed(1),
        target: evaluation.levers.st_night_dryback_pct.toFixed(1),
      },
      gbi_dryback_score: {
        actual: evaluation.scores.gbi_dryback_score.toFixed(2),
        target: '—',
      },
      dif_temp: {
        actual: ext.dif_temp.toFixed(2),
        target: evaluation.levers.st_dif_temp.toFixed(2),
      },
      t_day: {
        actual: ext.t_day.toFixed(1),
        target: evaluation.levers.st_t_day.toFixed(1),
      },
      t_night: {
        actual: ext.t_night.toFixed(1),
        target: evaluation.levers.st_t_night.toFixed(1),
      },
      vwc: {
        actual: ext.vwc.toFixed(1),
        target: evaluation.levers.st_vwc.toFixed(1),
      },
      feed_ec: {
        actual: ext.feed_ec.toFixed(2),
        target: evaluation.levers.st_feed_ec.toFixed(2),
      },
      drain_ec: {
        actual: ext.drain_ec.toFixed(2),
        target: ext.st_drain_ec.toFixed(2),
      },
      screen1_pct: {
        actual: String(ext.screen1_pct),
        target: String(evaluation.levers.st_screen1_pct),
      },
      screen2_pct: {
        actual: String(ext.screen2_pct),
        target: String(evaluation.levers.st_screen2_pct),
      },
      rtr: {
        actual: ext.rtr.toFixed(2),
        target: ext.st_rtr.toFixed(2),
      },
      cn_ratio: {
        actual: evaluation.cn_ratio.toFixed(4),
        target: evaluation.st_cn_ratio.toFixed(2),
      },
      cum_pn_daily: {
        actual: input.cum_pn_daily.toFixed(3),
        target: ext.st_cum_pn_daily.toFixed(2),
      },
      dli_daily: {
        actual: ext.dli_daily.toFixed(1),
        target: ext.st_dli_daily.toFixed(1),
      },
      co2_ppm: {
        actual: String(ext.co2_ppm),
        target: String(ext.st_co2_ppm),
      },
      n_supply_daily: {
        actual: input.n_supply_daily.toFixed(3),
        target: ext.st_n_supply_daily.toFixed(2),
      },
      irr_vol_daily: {
        actual: ext.irr_vol_daily.toFixed(2),
        target: ext.st_irr_vol_daily.toFixed(2),
      },
      steering_stage: {
        actual: evaluation.steering_stage,
        target: ext.st_steering_stage,
      },
      steering_active: {
        actual: String(evaluation.steering_active),
        target: String(ext.st_steering_active),
      },
      tr_ratio: {
        actual: ext.tr_ratio.toFixed(2),
        target: ext.st_tr_ratio.toFixed(2),
      },
      tr_index: {
        actual: input.tr_index.toFixed(2),
        target: ext.st_tr_index.toFixed(2),
      },
      cwsi: {
        actual: input.cwsi.toFixed(2),
        target: ext.st_cwsi.toFixed(2),
      },
    }),
    [input, ext, evaluation],
  );

  const filtered = STANDARD_VARIABLE_REGISTRY.filter((item) => {
    const matchesCat = catFilter === 'ALL' || item.category === catFilter;
    const q = query.trim().toLowerCase();
    const matchesQ =
      !q ||
      item.actualCode.toLowerCase().includes(q) ||
      item.targetCode.toLowerCase().includes(q) ||
      item.labelKo.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  const exactPythonJsonOutput = useMemo(
    () =>
      JSON.stringify(
        {
          scores: evaluation.scores,
          gbi_score: evaluation.gbi_score,
          st_gbi_score: evaluation.st_gbi_score,
          cn_ratio: evaluation.cn_ratio,
          st_cn_ratio: evaluation.st_cn_ratio,
          steering_stage: evaluation.steering_stage,
          steering_active: evaluation.steering_active,
          reason: evaluation.reason,
          levers: evaluation.levers,
        },
        null,
        2,
      ),
    [evaluation],
  );

  const handleCopyPy = () => {
    navigator.clipboard.writeText(PYTHON_ENGINE_SOURCE);
    setCopiedPy(true);
    setTimeout(() => setCopiedPy(false), 1800);
  };

  return (
    <div className="flex-1 min-w-0 space-y-5">
      {/* Standard 4.2 Variable Code Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              4.2장 표준 변수코드 레지스트리 (실측·연산 / st_ 기준·목표)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              진단 · 5대 조향 레버 처방 · C/N 및 안전 상태 전체 변수코드와 실시간 연산값이 연동됩니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="변수코드 / 항목 검색..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:border-emerald-600 focus:outline-none w-48"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {['ALL', '진단 (4.2.1)', '처방 레버 (4.2.2)', 'C/N 및 상태 (4.2.3)'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    catFilter === cat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat === 'ALL' ? '전체' : cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">분류</th>
                <th className="py-2 px-3 font-medium">실측·연산 코드</th>
                <th className="py-2 px-3 font-medium text-right">현재값</th>
                <th className="py-2 px-3 font-medium">기준·목표 코드</th>
                <th className="py-2 px-3 font-medium text-right">목표값</th>
                <th className="py-2 px-3 font-medium">단위</th>
                <th className="py-2 pl-3 font-medium">설명</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const live = liveValueMap[item.actualCode] ?? { actual: '—', target: '—' };
                return (
                  <tr key={item.actualCode} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-3 text-slate-500 whitespace-nowrap">{item.category}</td>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {item.actualCode}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {live.actual}
                    </td>
                    <td className="py-2 px-3 font-mono text-emerald-700 whitespace-nowrap">
                      {item.targetCode}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      {live.target}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                      {item.unit}
                    </td>
                    <td className="py-2 pl-3 text-slate-600">
                      <span className="font-medium text-slate-800">{item.labelKo}</span> —{' '}
                      {item.description}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    검색 조건에 일치하는 변수코드가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Engine Source & Live JSON Output */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            evaluate_crop_steering() 실시간 반환 JSON
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            첨부된 <span className="font-mono">crop_steering_engine.py</span> 반환 딕셔너리와 동일한 스키마
          </p>
          <pre className="mt-3 p-3.5 rounded-md bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
            {exactPythonJsonOutput}
          </pre>
        </section>

        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                crop_steering_engine.py 원본 연산 엔진
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                함수명(evaluate_crop_steering), 가중치(0.30, 0.25, 0.25, 0.10, 0.10), 수식 변경 없이 1:1 탑재
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyPy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedPy ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedPy ? '복사됨' : 'Python 코드 복사'}
            </button>
          </div>
          <pre className="p-3.5 rounded-md bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-[420px] leading-relaxed">
            {PYTHON_ENGINE_SOURCE}
          </pre>
        </section>
      </div>
    </div>
  );
};
