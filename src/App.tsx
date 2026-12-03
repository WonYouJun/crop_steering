import { useEffect, useMemo, useState } from 'react';
import {
  ExtendedTelemetryContext,
  LIFE_CYCLE_9S,
  SCENARIO_PRESETS,
  SimulationStepRecord,
  SteeringInput,
  TIME_PERIOD_9P,
  evaluate_crop_steering,
  simulateNextDayStep,
} from './engine/cropSteeringEngine';
import { ControlSidebar } from './components/ControlSidebar';
import { OverviewConsole } from './components/OverviewConsole';
import { DiagnosisView } from './components/DiagnosisView';
import { PrescriptionView } from './components/PrescriptionView';
import { RegistryAndEngineView } from './components/RegistryAndEngineView';
import { SwingAnalysisView } from './components/SwingAnalysisView';

type ActiveTab = 'overview' | 'diagnosis' | 'prescription' | 'swing' | 'registry';

function createInitialContext(presetIndex = 0): {
  input: SteeringInput;
  ext: ExtendedTelemetryContext;
} {
  const preset = SCENARIO_PRESETS[presetIndex] ?? SCENARIO_PRESETS[0];
  const sIdx = preset.ext.s_stage_idx ?? 6;
  const pIdx = preset.ext.p_period_idx ?? 2;
  const sDef = LIFE_CYCLE_9S[sIdx - 1] ?? LIFE_CYCLE_9S[5];
  const pDef = TIME_PERIOD_9P[pIdx - 1] ?? TIME_PERIOD_9P[1];

  const ext: ExtendedTelemetryContext = {
    s_stage_idx: sIdx,
    p_period_idx: pIdx,
    st_truss_dist_cm: 17.5,
    st_leaf_posture_code: 'FLAT',
    st_leaf_spad: 42.5,
    t_day: preset.ext.t_day ?? sDef.st_t_day,
    t_night: preset.ext.t_night ?? sDef.st_t_night,
    dif_temp: preset.ext.dif_temp ?? sDef.st_t_day - sDef.st_t_night,
    vwc: preset.ext.vwc ?? sDef.st_vwc,
    feed_ec: preset.ext.feed_ec ?? sDef.st_feed_ec,
    drain_ec: preset.ext.drain_ec ?? sDef.st_feed_ec + 0.6,
    st_drain_ec: Number((sDef.st_feed_ec + 0.6).toFixed(2)),
    screen1_pct: pDef.screen1_default,
    screen2_pct: pDef.screen2_default,
    rtr: preset.ext.rtr ?? sDef.st_rtr,
    st_rtr: sDef.st_rtr,
    st_cum_pn_daily: 1.0,
    dli_daily: preset.ext.dli_daily ?? 19.0,
    st_dli_daily: 18.0,
    co2_ppm: preset.ext.co2_ppm ?? 750,
    st_co2_ppm: 750,
    st_n_supply_daily: 1.0,
    irr_vol_daily: preset.ext.irr_vol_daily ?? 2.5,
    st_irr_vol_daily: 2.5,
    tr_ratio: preset.ext.tr_ratio ?? preset.input.tr_index,
    st_tr_ratio: 1.5,
    st_tr_index: 1.5,
    st_cwsi: 0.25,
    t_leaf: preset.ext.t_leaf ?? 23.6,
    dli_cutoff: 12.0,
    dynamic_lsp_active: true,
    st_steering_stage: 'STANDBY',
    st_steering_active: 0,
  };

  return {
    input: { ...preset.input },
    ext,
  };
}

export default function App() {
  const initial = useMemo(() => createInitialContext(0), []);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [activePresetId, setActivePresetId] = useState<string>(SCENARIO_PRESETS[0].id);
  const [input, setInput] = useState<SteeringInput>(initial.input);
  const [ext, setExt] = useState<ExtendedTelemetryContext>(initial.ext);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  const evaluation = useMemo(() => evaluate_crop_steering(input), [input]);

  const [history, setHistory] = useState<SimulationStepRecord[]>(() => {
    const firstEval = evaluate_crop_steering(initial.input);
    return [
      {
        day: 0,
        gbi_score: firstEval.gbi_score,
        cn_ratio: firstEval.cn_ratio,
        steering_stage: firstEval.steering_stage,
        steering_active: firstEval.steering_active,
        stem_diameter: initial.input.stem_diameter,
        night_dryback_pct: initial.input.night_dryback_pct,
        cwsi: initial.input.cwsi,
        tr_index: initial.input.tr_index,
        st_vwc: firstEval.levers.st_vwc,
        st_feed_ec: firstEval.levers.st_feed_ec,
        reason: firstEval.reason,
      },
    ];
  });

  // Sync Day 0 record when user edits inputs at day 0
  useEffect(() => {
    if (history.length === 1) {
      setHistory([
        {
          day: 0,
          gbi_score: evaluation.gbi_score,
          cn_ratio: evaluation.cn_ratio,
          steering_stage: evaluation.steering_stage,
          steering_active: evaluation.steering_active,
          stem_diameter: input.stem_diameter,
          night_dryback_pct: input.night_dryback_pct,
          cwsi: input.cwsi,
          tr_index: input.tr_index,
          st_vwc: evaluation.levers.st_vwc,
          st_feed_ec: evaluation.levers.st_feed_ec,
          reason: evaluation.reason,
        },
      ]);
    }
  }, [evaluation, input, history.length]);

  const handleStepDay = () => {
    const { nextInput, nextExt } = simulateNextDayStep(input, ext, evaluation);
    const nextEval = evaluate_crop_steering(nextInput);

    setInput(nextInput);
    setExt({
      ...nextExt,
      st_steering_stage: nextEval.steering_stage,
      st_steering_active: nextEval.steering_active,
    });

    setHistory((prev) => {
      const nextDay = prev.length > 0 ? prev[prev.length - 1].day + 1 : 1;
      const trimmed = prev.length >= 21 ? prev.slice(prev.length - 20) : prev;
      return [
        ...trimmed,
        {
          day: nextDay,
          gbi_score: nextEval.gbi_score,
          cn_ratio: nextEval.cn_ratio,
          steering_stage: nextEval.steering_stage,
          steering_active: nextEval.steering_active,
          stem_diameter: nextInput.stem_diameter,
          night_dryback_pct: nextInput.night_dryback_pct,
          cwsi: nextInput.cwsi,
          tr_index: nextInput.tr_index,
          st_vwc: nextEval.levers.st_vwc,
          st_feed_ec: nextEval.levers.st_feed_ec,
          reason: nextEval.reason,
        },
      ];
    });
  };

  useEffect(() => {
    if (!isAutoPlaying) return;
    if (history.length > 1 && evaluation.steering_stage === 'STANDBY' && evaluation.steering_active === 0) {
      setIsAutoPlaying(false);
      return;
    }
    if (history.length >= 16) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      handleStepDay();
    }, 650);
    return () => window.clearTimeout(timer);
  });

  const handleSelectPreset = (presetId: string) => {
    const idx = SCENARIO_PRESETS.findIndex((p) => p.id === presetId);
    if (idx === -1) return;
    setIsAutoPlaying(false);
    setActivePresetId(presetId);
    const next = createInitialContext(idx);
    setInput(next.input);
    setExt(next.ext);
    const ev = evaluate_crop_steering(next.input);
    setHistory([
      {
        day: 0,
        gbi_score: ev.gbi_score,
        cn_ratio: ev.cn_ratio,
        steering_stage: ev.steering_stage,
        steering_active: ev.steering_active,
        stem_diameter: next.input.stem_diameter,
        night_dryback_pct: next.input.night_dryback_pct,
        cwsi: next.input.cwsi,
        tr_index: next.input.tr_index,
        st_vwc: ev.levers.st_vwc,
        st_feed_ec: ev.levers.st_feed_ec,
        reason: ev.reason,
      },
    ]);
  };

  const handleSelectSpCoordinate = (sIdx: number, pIdx: number) => {
    const sDef = LIFE_CYCLE_9S[sIdx - 1] ?? LIFE_CYCLE_9S[5];
    const pDef = TIME_PERIOD_9P[pIdx - 1] ?? TIME_PERIOD_9P[1];

    setInput((prev) => ({
      ...prev,
      st_stem_diameter: sDef.st_stem_diameter,
      st_transpiration_daily: sDef.st_transpiration_daily,
      st_t_day: sDef.st_t_day,
      st_t_night: sDef.st_t_night,
      st_vwc: sDef.st_vwc,
      st_night_dryback_pct: sDef.st_night_dryback_pct,
      st_feed_ec: sDef.st_feed_ec,
      st_screen1_pct: pDef.screen1_default,
      st_screen2_pct: pDef.screen2_default,
    }));

    setExt((prev) => ({
      ...prev,
      s_stage_idx: sIdx,
      p_period_idx: pIdx,
      st_rtr: sDef.st_rtr,
      st_drain_ec: Number((sDef.st_feed_ec + 0.6).toFixed(2)),
    }));
  };

  const handleChangeInput = <K extends keyof SteeringInput>(
    key: K,
    value: SteeringInput[K],
  ) => {
    setIsAutoPlaying(false);
    setActivePresetId('custom');
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  const handleChangeExt = <K extends keyof ExtendedTelemetryContext>(
    key: K,
    value: ExtendedTelemetryContext[K],
  ) => {
    setIsAutoPlaying(false);
    setActivePresetId('custom');
    setExt((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetHistory = () => {
    setIsAutoPlaying(false);
    if (activePresetId !== 'custom') {
      handleSelectPreset(activePresetId);
    } else {
      setHistory([
        {
          day: 0,
          gbi_score: evaluation.gbi_score,
          cn_ratio: evaluation.cn_ratio,
          steering_stage: evaluation.steering_stage,
          steering_active: evaluation.steering_active,
          stem_diameter: input.stem_diameter,
          night_dryback_pct: input.night_dryback_pct,
          cwsi: input.cwsi,
          tr_index: input.tr_index,
          st_vwc: evaluation.levers.st_vwc,
          st_feed_ec: evaluation.levers.st_feed_ec,
          reason: evaluation.reason,
        },
      ]);
    }
  };

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'overview', label: '종합 관제' },
    { id: 'diagnosis', label: '생육 진단' },
    { id: 'prescription', label: '5대 레버 처방' },
    { id: 'swing', label: '스윙 분석·예측' },
    { id: 'registry', label: '변수코드·엔진' },
  ];

  const currentDay = history.length > 0 ? history[history.length - 1].day : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-6 py-3.5">
        <div className="max-w-[1480px] mx-auto flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            CropSteering 4.2
          </a>

          <nav className="flex items-center gap-6 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                  activeTab === item.id
                    ? 'text-slate-900 border-emerald-600'
                    : 'text-slate-500 border-transparent hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleStepDay}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              1일 스텝 실행
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Toolbar: Presets & 9S-9P S-P Coordinate Strip */}
      <div className="bg-white border-b border-slate-200 px-6 py-2.5">
        <div className="max-w-[1480px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">시나리오:</span>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
              {SCENARIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  title={preset.summary}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    activePresetId === preset.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">9S-9P 좌표:</span>
              <select
                value={ext.s_stage_idx}
                onChange={(e) => handleSelectSpCoordinate(Number(e.target.value), ext.p_period_idx)}
                className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {LIFE_CYCLE_9S.map((s) => (
                  <option key={s.code} value={s.idx}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
              <select
                value={ext.p_period_idx}
                onChange={(e) => handleSelectSpCoordinate(ext.s_stage_idx, Number(e.target.value))}
                className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {TIME_PERIOD_9P.map((p) => (
                  <option key={p.code} value={p.idx}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </label>

            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span className="font-mono tabular-nums text-slate-700">
              시뮬레이션 경과: <strong>Day {currentDay}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <main className="flex-1 w-full max-w-[1480px] mx-auto px-6 py-6 flex flex-col lg:flex-row items-start gap-6">
        {activeTab !== 'swing' && (
          <ControlSidebar
            input={input}
            ext={ext}
            onChangeInput={handleChangeInput}
            onChangeExt={handleChangeExt}
          />
        )}

        {activeTab === 'overview' && (
          <OverviewConsole
            input={input}
            ext={ext}
            evaluation={evaluation}
            history={history}
            isAutoPlaying={isAutoPlaying}
            onStepDay={handleStepDay}
            onToggleAutoPlay={() => setIsAutoPlaying((prev) => !prev)}
            onResetHistory={handleResetHistory}
          />
        )}

        {activeTab === 'diagnosis' && (
          <DiagnosisView input={input} ext={ext} evaluation={evaluation} />
        )}

        {activeTab === 'prescription' && (
          <PrescriptionView
            input={input}
            ext={ext}
            evaluation={evaluation}
            onSelectSpCoordinate={handleSelectSpCoordinate}
          />
        )}

        {activeTab === 'swing' && <SwingAnalysisView />}

        {activeTab === 'registry' && (
          <RegistryAndEngineView input={input} ext={ext} evaluation={evaluation} />
        )}
      </main>
    </div>
  );
}
