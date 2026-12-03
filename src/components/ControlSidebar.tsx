import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  ExtendedTelemetryContext,
  LeafPostureCode,
  SteeringInput,
  SteeringStage,
} from '../engine/cropSteeringEngine';

interface ControlSidebarProps {
  input: SteeringInput;
  ext: ExtendedTelemetryContext;
  onChangeInput: <K extends keyof SteeringInput>(key: K, value: SteeringInput[K]) => void;
  onChangeExt: <K extends keyof ExtendedTelemetryContext>(
    key: K,
    value: ExtendedTelemetryContext[K],
  ) => void;
}

interface SliderRowProps {
  label: string;
  code: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  targetHint?: string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  code,
  value,
  min,
  max,
  step,
  unit,
  targetHint,
  onChange,
}) => {
  return (
    <div className="py-2.5 border-b border-slate-100 last:border-b-0">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-800 truncate">{label}</div>
          <div className="font-mono text-[11px] text-slate-400 truncate">
            {code}
            {targetHint ? ` · ${targetHint}` : ''}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              if (!Number.isNaN(parsed)) {
                onChange(parsed);
              }
            }}
            className="w-[72px] rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs font-medium text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
          />
          <span className="font-mono text-[11px] text-slate-400 w-9 text-left truncate">
            {unit}
          </span>
        </div>
      </div>
      <input
        type="range"
        value={Math.min(max, Math.max(min, value))}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
      />
    </div>
  );
};

export const ControlSidebar: React.FC<ControlSidebarProps> = ({
  input,
  ext,
  onChangeInput,
  onChangeExt,
}) => {
  const [openSections, setOpenSections] = useState({
    diagnosis: true,
    cnEnv: true,
    guardrails: true,
    baseline: false,
  });

  const toggle = (k: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [k]: !prev[k] }));

  return (
    <aside className="w-full lg:w-[360px] xl:w-[380px] shrink-0 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
      {/* Section 1: 4.2.1 Morphology & Energy Metabolism */}
      <div>
        <button
          type="button"
          onClick={() => toggle('diagnosis')}
          className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-xs font-semibold text-slate-900">
              1. 생육 진단 실측 입력 (4.2.1)
            </div>
            <div className="text-[11px] text-slate-500">
              형태(D·A·C) 및 에너지 대사(T·W) 센서값
            </div>
          </div>
          {openSections.diagnosis ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openSections.diagnosis && (
          <div className="px-4 pb-3">
            <SliderRow
              label="줄기 직경 (D)"
              code="stem_diameter"
              targetHint={`st: ${input.st_stem_diameter}mm`}
              value={input.stem_diameter}
              min={6.0}
              max={16.0}
              step={0.1}
              unit="mm"
              onChange={(v) => onChangeInput('stem_diameter', v)}
            />
            <SliderRow
              label="기준 줄기 직경"
              code="st_stem_diameter"
              value={input.st_stem_diameter}
              min={7.0}
              max={14.0}
              step={0.1}
              unit="mm"
              onChange={(v) => onChangeInput('st_stem_diameter', v)}
            />
            <SliderRow
              label="생장점~화방 거리 (A)"
              code="truss_dist_cm"
              targetHint="적정 15~20cm"
              value={input.truss_dist_cm}
              min={10.0}
              max={26.0}
              step={0.5}
              unit="cm"
              onChange={(v) => onChangeInput('truss_dist_cm', v)}
            />

            {/* 상부 엽자세 코드 */}
            <div className="py-2.5 border-b border-slate-100">
              <div className="flex items-center justify-between mb-1.5">
                <div>
                  <div className="text-xs font-medium text-slate-800">상부 엽자세 (A)</div>
                  <div className="font-mono text-[11px] text-slate-400">
                    leaf_posture_code · st: FLAT
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                {(['UP', 'FLAT', 'CURL'] as LeafPostureCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onChangeInput('leaf_posture_code', code)}
                    className={`py-1.5 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      input.leaf_posture_code === code
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <SliderRow
              label="엽색 SPAD (C)"
              code="leaf_spad"
              targetHint="적정 40~45"
              value={input.leaf_spad}
              min={28.0}
              max={58.0}
              step={0.5}
              unit="SPAD"
              onChange={(v) => onChangeInput('leaf_spad', v)}
            />
            <SliderRow
              label="일일 증산량 (T)"
              code="transpiration_daily"
              targetHint={`st: ${input.st_transpiration_daily}`}
              value={input.transpiration_daily}
              min={0.5}
              max={6.5}
              step={0.1}
              unit="L/m²"
              onChange={(v) => onChangeInput('transpiration_daily', v)}
            />
            <SliderRow
              label="기준 증산량"
              code="st_transpiration_daily"
              value={input.st_transpiration_daily}
              min={0.5}
              max={6.0}
              step={0.1}
              unit="L/m²"
              onChange={(v) => onChangeInput('st_transpiration_daily', v)}
            />
            <SliderRow
              label="야간 드라이백 (W)"
              code="night_dryback_pct"
              targetHint="적정 10~14%"
              value={input.night_dryback_pct}
              min={1.0}
              max={24.0}
              step={0.5}
              unit="%"
              onChange={(v) => onChangeInput('night_dryback_pct', v)}
            />
          </div>
        )}
      </div>

      {/* Section 2: 4.2.3 C/N & Environment */}
      <div>
        <button
          type="button"
          onClick={() => toggle('cnEnv')}
          className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-xs font-semibold text-slate-900">
              2. C/N율 · 환경 실측 입력 (4.2.3)
            </div>
            <div className="text-[11px] text-slate-500">
              광합성 적산 · 질소 유입 · DLI · CO2 · 근권
            </div>
          </div>
          {openSections.cnEnv ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openSections.cnEnv && (
          <div className="px-4 pb-3">
            <SliderRow
              label="일일 광합성 적산값"
              code="cum_pn_daily"
              targetHint="기준 1.00"
              value={input.cum_pn_daily}
              min={0.4}
              max={1.8}
              step={0.02}
              unit="idx"
              onChange={(v) => onChangeInput('cum_pn_daily', v)}
            />
            <SliderRow
              label="일일 질소 유입 지수"
              code="n_supply_daily"
              targetHint="기준 1.00"
              value={input.n_supply_daily}
              min={0.4}
              max={1.8}
              step={0.02}
              unit="idx"
              onChange={(v) => onChangeInput('n_supply_daily', v)}
            />
            <SliderRow
              label="일일 적산광량 (DLI)"
              code="dli_daily"
              targetHint={`cutoff: ${ext.dli_cutoff}`}
              value={ext.dli_daily}
              min={4.0}
              max={32.0}
              step={0.2}
              unit="mol"
              onChange={(v) => onChangeExt('dli_daily', v)}
            />
            <SliderRow
              label="시설 내 CO2 농도"
              code="co2_ppm"
              targetHint={`st: ${ext.st_co2_ppm}`}
              value={ext.co2_ppm}
              min={350}
              max={1200}
              step={10}
              unit="ppm"
              onChange={(v) => onChangeExt('co2_ppm', v)}
            />
            <SliderRow
              label="일일 총 관수량"
              code="irr_vol_daily"
              value={ext.irr_vol_daily}
              min={0.5}
              max={5.0}
              step={0.05}
              unit="L/m²"
              onChange={(v) => onChangeExt('irr_vol_daily', v)}
            />
            <SliderRow
              label="실측 배지 함수율"
              code="vwc"
              targetHint={`9S-9P: ${input.st_vwc}%`}
              value={ext.vwc}
              min={45.0}
              max={82.0}
              step={0.5}
              unit="%"
              onChange={(v) => onChangeExt('vwc', v)}
            />
            <SliderRow
              label="실측 급액 EC / 배액 EC"
              code="feed_ec"
              targetHint={`drain_ec: ${ext.drain_ec}`}
              value={ext.feed_ec}
              min={1.0}
              max={4.0}
              step={0.1}
              unit="dS/m"
              onChange={(v) => onChangeExt('feed_ec', v)}
            />
          </div>
        )}
      </div>

      {/* Section 3: Safety Guardrails & Current Stage */}
      <div>
        <button
          type="button"
          onClick={() => toggle('guardrails')}
          className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-xs font-semibold text-slate-900">
              3. 안전 가드레일 및 현재 단계
            </div>
            <div className="text-[11px] text-slate-500">
              CWSI · T/R 지수 · 엽온 · DLI 컷오프 · 종료 판정용 이전 단계
            </div>
          </div>
          {openSections.guardrails ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openSections.guardrails && (
          <div className="px-4 pb-3">
            <SliderRow
              label="수분 스트레스 지수"
              code="cwsi"
              targetHint="임계 >= 0.60"
              value={input.cwsi}
              min={0.05}
              max={0.95}
              step={0.01}
              unit="idx"
              onChange={(v) => onChangeInput('cwsi', v)}
            />
            <SliderRow
              label="T/R 스트레스 지수"
              code="tr_index"
              targetHint="임계 >= 2.50"
              value={input.tr_index}
              min={0.8}
              max={3.4}
              step={0.05}
              unit="idx"
              onChange={(v) => {
                onChangeInput('tr_index', v);
                onChangeExt('tr_ratio', v);
              }}
            />
            <SliderRow
              label="적외선 엽온"
              code="t_leaf"
              targetHint={`t_day: ${ext.t_day}°C`}
              value={ext.t_leaf}
              min={14.0}
              max={35.0}
              step={0.2}
              unit="°C"
              onChange={(v) => onChangeExt('t_leaf', v)}
            />

            {/* current_stage selector */}
            <div className="py-2.5">
              <div className="flex items-center justify-between mb-1.5">
                <div>
                  <div className="text-xs font-medium text-slate-800">
                    현재 활성 조향 단계 (직전 사이클)
                  </div>
                  <div className="font-mono text-[11px] text-slate-400">
                    current_stage · C/N 정상 복귀 시 종료 판정 기준
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-md">
                {(['STANDBY', 'GEN_1', 'GEN_2', 'VEG_1', 'VEG_2'] as SteeringStage[]).map(
                  (stg) => (
                    <button
                      key={stg}
                      type="button"
                      onClick={() => onChangeInput('current_stage', stg)}
                      className={`py-1.5 px-1 text-[11px] font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        input.current_stage === stg
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {stg}
                    </button>
                  ),
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 4: 9S-9P Baseline Recipe */}
      <div>
        <button
          type="button"
          onClick={() => toggle('baseline')}
          className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-xs font-semibold text-slate-900">
              4. 표준 9S-9P 기준 레시피 (st_*)
            </div>
            <div className="text-[11px] text-slate-500">
              처방 산출의 기준선 (S-P 좌표 선택 시 자동 갱신)
            </div>
          </div>
          {openSections.baseline ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openSections.baseline && (
          <div className="px-4 pb-3">
            <SliderRow
              label="기준 주간 온도"
              code="st_t_day"
              value={input.st_t_day}
              min={18.0}
              max={29.0}
              step={0.5}
              unit="°C"
              onChange={(v) => onChangeInput('st_t_day', v)}
            />
            <SliderRow
              label="기준 야간 온도"
              code="st_t_night"
              value={input.st_t_night}
              min={12.0}
              max={22.0}
              step={0.5}
              unit="°C"
              onChange={(v) => onChangeInput('st_t_night', v)}
            />
            <SliderRow
              label="기준 배지 함수율"
              code="st_vwc"
              value={input.st_vwc}
              min={50.0}
              max={78.0}
              step={0.5}
              unit="%"
              onChange={(v) => onChangeInput('st_vwc', v)}
            />
            <SliderRow
              label="기준 야간 드라이백"
              code="st_night_dryback_pct"
              value={input.st_night_dryback_pct}
              min={4.0}
              max={18.0}
              step={0.5}
              unit="%"
              onChange={(v) => onChangeInput('st_night_dryback_pct', v)}
            />
            <SliderRow
              label="기준 급액 EC"
              code="st_feed_ec"
              value={input.st_feed_ec}
              min={1.4}
              max={3.4}
              step={0.1}
              unit="dS/m"
              onChange={(v) => onChangeInput('st_feed_ec', v)}
            />
            <SliderRow
              label="기준 1차/2차 스크린"
              code="st_screen2_pct"
              value={input.st_screen2_pct}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => onChangeInput('st_screen2_pct', v)}
            />
          </div>
        )}
      </div>
    </aside>
  );
};
