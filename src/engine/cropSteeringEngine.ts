export type LeafPostureCode = 'FLAT' | 'UP' | 'CURL';
export type SteeringStage = 'STANDBY' | 'GEN_1' | 'GEN_2' | 'VEG_1' | 'VEG_2';

/**
 * crop_steering_engine.py 의 SteeringInput 1:1 대응 구조체
 */
export interface SteeringInput {
  // 4.2.1 진단 지표 실측/연산값
  stem_diameter: number;
  st_stem_diameter: number;
  transpiration_daily: number;
  st_transpiration_daily: number;
  night_dryback_pct: number;
  truss_dist_cm: number;
  leaf_posture_code: LeafPostureCode;
  leaf_spad: number;

  // 4.2.3 C/N율 및 안전 가드레일 입력
  cum_pn_daily: number;
  n_supply_daily: number;
  cwsi: number;
  tr_index: number;
  current_stage: SteeringStage;

  // 4.2.2 기준 레시피 (9S-9P 기본값)
  st_t_day: number;
  st_t_night: number;
  st_vwc: number;
  st_night_dryback_pct: number;
  st_feed_ec: number;
  st_screen1_pct: number;
  st_screen2_pct: number;
}

/**
 * 대시보드·시뮬레이터에서 4.2장 전체 표준 변수코드(실측/기준·목표)를 통합 추적하기 위한 확장 컨텍스트
 */
export interface ExtendedTelemetryContext {
  // S-P 좌표 및 부가 실측 변수
  s_stage_idx: number; // 1..9 (9S)
  p_period_idx: number; // 1..9 (9P)
  st_truss_dist_cm: number;
  st_leaf_posture_code: LeafPostureCode;
  st_leaf_spad: number;

  // 5대 조향 레버 실측값 및 부가 목표값
  t_day: number;
  t_night: number;
  dif_temp: number;
  vwc: number;
  feed_ec: number;
  drain_ec: number;
  st_drain_ec: number;
  screen1_pct: number;
  screen2_pct: number;
  rtr: number;
  st_rtr: number;

  // C/N 및 대사/환경 실측·기준값
  st_cum_pn_daily: number;
  dli_daily: number;
  st_dli_daily: number;
  co2_ppm: number;
  st_co2_ppm: number;
  st_n_supply_daily: number;
  irr_vol_daily: number;
  st_irr_vol_daily: number;

  // 가드레일 / 스트레스 확장 지표
  tr_ratio: number;
  st_tr_ratio: number;
  st_tr_index: number;
  st_cwsi: number;
  t_leaf: number; // 적외선 엽온 (°C)
  dli_cutoff: number; // DLI 컷오프 임계값 (mol/m2/d)
  dynamic_lsp_active: boolean; // Dynamic LSP 활성 여부
  st_steering_stage: SteeringStage;
  st_steering_active: 0 | 1;
}

export interface SteeringScores {
  gbi_stem_score: number;
  gbi_transp_score: number;
  gbi_dryback_score: number;
  gbi_truss_leaf_score: number;
  gbi_spad_score: number;
}

export interface SteeringLevers {
  st_t_day: number;
  st_t_night: number;
  st_dif_temp: number;
  st_vwc: number;
  st_night_dryback_pct: number;
  st_feed_ec: number;
  st_screen1_pct: number;
  st_screen2_pct: number;
}

export interface SteeringEvaluationResult {
  scores: SteeringScores;
  gbi_score: number;
  st_gbi_score: number;
  cn_ratio: number;
  st_cn_ratio: number;
  steering_stage: SteeringStage;
  steering_active: 0 | 1;
  reason: string;
  levers: SteeringLevers;
  // 대시보드 보조 판별 플래그 (엔진 내부 계산 기반)
  cn_balanced: boolean;
  stress_override: boolean;
  stage_alert_label: string;
  stage_alert_severity: 'nominal' | 'warning' | 'critical';
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

/** 목표 대비 편차율(%)을 -0.5 ~ +0.5 점수로 환산 */
export function _score_ratio_deviation(actual: number, target: number): number {
  if (target <= 0) {
    return 0.0;
  }
  const dev = (actual - target) / target;
  if (dev > 0.25) return 0.50;
  if (dev > 0.15) return 0.25;
  if (dev >= -0.10) return 0.0;
  if (dev >= -0.25) return -0.25;
  return -0.50;
}

/** 야간 드라이백(%) 기반 점수 (-0.5: 과건조/생식, +0.5: 과습/영양) */
export function _score_dryback(dryback_pct: number): number {
  if (dryback_pct < 5.0) return 0.50;
  if (dryback_pct < 10.0) return 0.25;
  if (dryback_pct <= 15.0) return 0.0;
  if (dryback_pct <= 20.0) return -0.25;
  return -0.50;
}

/** 화방 거리(cm) 및 상부 엽자세 코드 기반 점수 */
export function _score_truss_and_leaf(
  truss_dist_cm: number,
  leaf_posture_code: string,
): number {
  let dist_score: number;
  if (truss_dist_cm > 20.0) {
    dist_score = 0.50;
  } else if (truss_dist_cm >= 15.0) {
    dist_score = 0.0;
  } else if (truss_dist_cm >= 14.0) {
    dist_score = -0.25;
  } else {
    dist_score = -0.50;
  }

  const posture = (leaf_posture_code || 'FLAT').toUpperCase();
  const posture_map: Record<string, number> = {
    UP: 0.25,
    FLAT: 0.0,
    CURL: -0.25,
  };
  const posture_score = posture_map[posture] ?? 0.0;
  const raw = (dist_score + posture_score) / 2.0;
  return Math.max(-0.50, Math.min(0.50, roundTo(raw, 4)));
}

/** SPAD(엽록소/질소 상태) 기반 점수 */
export function _score_spad(spad: number): number {
  if (spad >= 51.0) return 0.50;
  if (spad >= 46.0) return 0.25;
  if (spad >= 40.0) return 0.0;
  if (spad >= 35.0) return -0.25;
  return -0.50;
}

/**
 * 4.2.1 진단 -> 4.2.3 C/N 종료·강도 판정 -> 4.2.2 5대 레버 처방 산출
 * crop_steering_engine.py의 evaluate_crop_steering과 수식·가중치·변수코드·판정 로직이 100% 동일합니다.
 */
export function evaluate_crop_steering(inp: SteeringInput): SteeringEvaluationResult {
  const d_score = _score_ratio_deviation(inp.stem_diameter, inp.st_stem_diameter);
  const t_score = _score_ratio_deviation(inp.transpiration_daily, inp.st_transpiration_daily);
  const w_score = _score_dryback(inp.night_dryback_pct);
  const a_score = _score_truss_and_leaf(inp.truss_dist_cm, inp.leaf_posture_code);
  const c_score = _score_spad(inp.leaf_spad);

  // 4.2.1 GBI = 0.30*D + 0.25*T + 0.25*W + 0.10*A + 0.10*C
  const gbi_score = roundTo(
    0.30 * d_score +
      0.25 * t_score +
      0.25 * w_score +
      0.10 * a_score +
      0.10 * c_score,
    4,
  );

  // 4.2.3 정규화 C/N 지수 (기준 1.0, 정상 밴드 0.90 ~ 1.10)
  const denom = Math.max(inp.n_supply_daily, 1e-6);
  const cn_ratio = roundTo(inp.cum_pn_daily / denom, 4);
  const cn_balanced = cn_ratio >= 0.90 && cn_ratio <= 1.10;

  // 안전 가드레일 체크
  const stress_override = inp.cwsi >= 0.60 || inp.tr_index >= 2.50;

  // 처방 단계 결정 및 종료 판정
  let stage: SteeringStage;
  let steering_active: 0 | 1;
  let reason: string;

  if (stress_override) {
    stage = 'VEG_1';
    steering_active = 1;
    reason = '안전 가드레일(CWSI/TR) 발동: 과도한 생식·건조 스트레스 완화';
  } else if (
    inp.current_stage !== 'STANDBY' &&
    cn_balanced &&
    Math.abs(gbi_score) < 0.20
  ) {
    stage = 'STANDBY';
    steering_active = 0;
    reason = `C/N율(${cn_ratio}) 정상 밴드(0.90~1.10) 복귀 및 GBI 안정화로 조향 종료`;
  } else {
    if (gbi_score >= 0.40) {
      stage = 'GEN_2';
      steering_active = 1;
      reason = '영양생장 과잉(GBI >= +0.40) -> 생식생장 2단계 유도';
    } else if (gbi_score >= 0.20) {
      stage = 'GEN_1';
      steering_active = 1;
      reason = '영양생장 경미(GBI >= +0.20) -> 생식생장 1단계 유도';
    } else if (gbi_score <= -0.40) {
      stage = 'VEG_2';
      steering_active = 1;
      reason = '생식생장 과잉(GBI <= -0.40) -> 영양생장 2단계 유도';
    } else if (gbi_score <= -0.20) {
      stage = 'VEG_1';
      steering_active = 1;
      reason = '생식생장 경미(GBI <= -0.20) -> 영양생장 1단계 유도';
    } else {
      stage = 'STANDBY';
      steering_active = 0;
      reason = 'GBI 균형 구간 내 유지';
    }
  }

  // 4.2.2 5대 조향 레버 목표치 산출
  let st_t_day = inp.st_t_day;
  let st_t_night = inp.st_t_night;
  let st_vwc = inp.st_vwc;
  let st_dryback = inp.st_night_dryback_pct;
  let st_feed_ec = inp.st_feed_ec;
  let st_screen2 = inp.st_screen2_pct;

  if (stage === 'GEN_1') {
    st_vwc = Math.max(55.0, inp.st_vwc - 3.0);
    st_dryback = Math.max(inp.st_night_dryback_pct, 12.0);
    st_feed_ec = roundTo(inp.st_feed_ec + 0.1, 2);
  } else if (stage === 'GEN_2') {
    st_t_night = Math.min(inp.st_t_night, 14.0);
    st_vwc = 60.0;
    st_dryback = 13.5;
    st_feed_ec = roundTo(inp.st_feed_ec + 0.6, 2);
  } else if (stage === 'VEG_1') {
    st_t_night = Math.max(inp.st_t_night, 16.5);
    st_vwc = Math.min(75.0, Math.max(inp.st_vwc, 68.0));
    st_dryback = 6.0;
    st_feed_ec = roundTo(Math.max(1.0, inp.st_feed_ec - 0.2), 2);
    st_screen2 = Math.max(inp.st_screen2_pct, 20.0);
  } else if (stage === 'VEG_2') {
    st_t_day = 24.0;
    st_t_night = 17.5;
    st_vwc = 72.0;
    st_dryback = 4.5;
    st_feed_ec = roundTo(Math.max(1.0, inp.st_feed_ec - 0.4), 2);
    st_screen2 = Math.max(inp.st_screen2_pct, 30.0);
  }

  const st_dif_temp = roundTo(st_t_day - st_t_night, 2);

  // 4.2.3 단계별 대시보드 알림 문구 매핑
  let stage_alert_label = '표준 9S-9P 레시피 대기 중 (균형)';
  let stage_alert_severity: 'nominal' | 'warning' | 'critical' = 'nominal';
  if (stress_override) {
    stage_alert_label = '안전 가드레일 인터락 발동 (영양생장 1단계 강제 완화)';
    stage_alert_severity = 'critical';
  } else if (stage === 'GEN_1') {
    stage_alert_label = '생식생장 1단계 처방 중';
    stage_alert_severity = 'warning';
  } else if (stage === 'GEN_2') {
    stage_alert_label = '생식생장 2단계 처방 중 (과번무 경보)';
    stage_alert_severity = 'critical';
  } else if (stage === 'VEG_1') {
    stage_alert_label = '영양생장 1단계 처방 중';
    stage_alert_severity = 'warning';
  } else if (stage === 'VEG_2') {
    stage_alert_label = '영양생장 2단계 처방 중 (초세 왜화 경보)';
    stage_alert_severity = 'critical';
  }

  return {
    scores: {
      gbi_stem_score: d_score,
      gbi_transp_score: t_score,
      gbi_dryback_score: w_score,
      gbi_truss_leaf_score: a_score,
      gbi_spad_score: c_score,
    },
    gbi_score,
    st_gbi_score: 0.0,
    cn_ratio,
    st_cn_ratio: 1.0,
    steering_stage: stage,
    steering_active,
    reason,
    levers: {
      st_t_day,
      st_t_night,
      st_dif_temp,
      st_vwc,
      st_night_dryback_pct: st_dryback,
      st_feed_ec,
      st_screen1_pct: inp.st_screen1_pct,
      st_screen2_pct: st_screen2,
    },
    cn_balanced,
    stress_override,
    stage_alert_label,
    stage_alert_severity,
  };
}

export interface SpStageDefinition {
  idx: number;
  code: string;
  name: string;
  st_stem_diameter: number;
  st_transpiration_daily: number;
  st_t_day: number;
  st_t_night: number;
  st_vwc: number;
  st_night_dryback_pct: number;
  st_feed_ec: number;
  st_rtr: number;
}

export const LIFE_CYCLE_9S: SpStageDefinition[] = [
  { idx: 1, code: 'S1', name: '정식·활착기', st_stem_diameter: 8.5, st_transpiration_daily: 1.4, st_t_day: 23.0, st_t_night: 17.5, st_vwc: 72.0, st_night_dryback_pct: 6.0, st_feed_ec: 1.8, st_rtr: 1.8 },
  { idx: 2, code: 'S2', name: '초기 영양신장기', st_stem_diameter: 9.5, st_transpiration_daily: 2.0, st_t_day: 23.5, st_t_night: 17.0, st_vwc: 70.0, st_night_dryback_pct: 8.0, st_feed_ec: 2.0, st_rtr: 2.0 },
  { idx: 3, code: 'S3', name: '1화방 개화·착과기', st_stem_diameter: 10.2, st_transpiration_daily: 2.6, st_t_day: 24.0, st_t_night: 16.5, st_vwc: 67.0, st_night_dryback_pct: 10.0, st_feed_ec: 2.2, st_rtr: 2.1 },
  { idx: 4, code: 'S4', name: '초기 과실비대기', st_stem_diameter: 10.8, st_transpiration_daily: 3.1, st_t_day: 24.0, st_t_night: 16.0, st_vwc: 66.0, st_night_dryback_pct: 11.0, st_feed_ec: 2.3, st_rtr: 2.2 },
  { idx: 5, code: 'S5', name: '중기 착과·비대 균형기', st_stem_diameter: 11.0, st_transpiration_daily: 3.4, st_t_day: 24.0, st_t_night: 16.0, st_vwc: 65.0, st_night_dryback_pct: 12.0, st_feed_ec: 2.4, st_rtr: 2.2 },
  { idx: 6, code: 'S6', name: '성숙·본격 수확기', st_stem_diameter: 11.0, st_transpiration_daily: 3.6, st_t_day: 24.0, st_t_night: 16.0, st_vwc: 65.0, st_night_dryback_pct: 12.0, st_feed_ec: 2.4, st_rtr: 2.3 },
  { idx: 7, code: 'S7', name: '중후기 연속 수확기', st_stem_diameter: 10.8, st_transpiration_daily: 3.8, st_t_day: 23.5, st_t_night: 15.5, st_vwc: 64.0, st_night_dryback_pct: 12.5, st_feed_ec: 2.5, st_rtr: 2.3 },
  { idx: 8, code: 'S8', name: '고부하 후기 수확기', st_stem_diameter: 10.4, st_transpiration_daily: 3.5, st_t_day: 23.0, st_t_night: 15.5, st_vwc: 65.0, st_night_dryback_pct: 11.5, st_feed_ec: 2.4, st_rtr: 2.1 },
  { idx: 9, code: 'S9', name: '적심·마무리 성숙기', st_stem_diameter: 10.0, st_transpiration_daily: 2.8, st_t_day: 22.5, st_t_night: 15.0, st_vwc: 62.0, st_night_dryback_pct: 13.0, st_feed_ec: 2.6, st_rtr: 2.0 },
];

export interface SpPeriodDefinition {
  idx: number;
  code: string;
  name: string;
  window: string;
  screen1_default: number;
  screen2_default: number;
  temp_offset: number;
}

export const TIME_PERIOD_9P: SpPeriodDefinition[] = [
  { idx: 1, code: 'P1', name: '일출 전 예열·활성기', window: '05:00–07:00', screen1_default: 30, screen2_default: 0, temp_offset: -1.5 },
  { idx: 2, code: 'P2', name: '오전 광합성 가속기', window: '07:00–10:30', screen1_default: 0, screen2_default: 0, temp_offset: 0.0 },
  { idx: 3, code: 'P3', name: '정오 고광량 피크기', window: '10:30–14:00', screen1_default: 0, screen2_default: 10, temp_offset: 1.0 },
  { idx: 4, code: 'P4', name: '오후 동화산출기', window: '14:00–16:30', screen1_default: 0, screen2_default: 0, temp_offset: 0.5 },
  { idx: 5, code: 'P5', name: '일몰 전 온도하강기', window: '16:30–18:30', screen1_default: 20, screen2_default: 0, temp_offset: -2.0 },
  { idx: 6, code: 'P6', name: '초저녁 전류 이행기', window: '18:30–21:30', screen1_default: 80, screen2_default: 0, temp_offset: -4.0 },
  { idx: 7, code: 'P7', name: '심야 호흡 안정기', window: '21:30–01:00', screen1_default: 100, screen2_default: 0, temp_offset: -7.5 },
  { idx: 8, code: 'P8', name: '새벽 드라이백 수렴기', window: '01:00–03:30', screen1_default: 100, screen2_default: 0, temp_offset: -8.0 },
  { idx: 9, code: 'P9', name: '여명 결로 방지기', window: '03:30–05:00', screen1_default: 60, screen2_default: 0, temp_offset: -6.0 },
];

export interface ScenarioPreset {
  id: string;
  label: string;
  summary: string;
  input: SteeringInput;
  ext: Partial<ExtendedTelemetryContext>;
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'sample_gen2',
    label: '과번무 경보 (GEN_2)',
    summary: 'crop_steering_engine.py __main__ 기본 샘플 · 줄기 13.8mm·증산 과다·드라이백 부족',
    input: {
      stem_diameter: 13.8,
      st_stem_diameter: 11.0,
      transpiration_daily: 4.8,
      st_transpiration_daily: 3.6,
      night_dryback_pct: 6.0,
      truss_dist_cm: 21.5,
      leaf_posture_code: 'UP',
      leaf_spad: 49.0,
      cum_pn_daily: 1.2,
      n_supply_daily: 1.1,
      cwsi: 0.22,
      tr_index: 1.45,
      current_stage: 'STANDBY',
      st_t_day: 24.0,
      st_t_night: 16.0,
      st_vwc: 65.0,
      st_night_dryback_pct: 12.0,
      st_feed_ec: 2.4,
      st_screen1_pct: 0.0,
      st_screen2_pct: 0.0,
    },
    ext: {
      s_stage_idx: 6,
      p_period_idx: 2,
      t_day: 24.2,
      t_night: 17.6,
      dif_temp: 6.6,
      vwc: 71.5,
      feed_ec: 2.2,
      drain_ec: 2.7,
      dli_daily: 19.8,
      co2_ppm: 780,
      irr_vol_daily: 2.95,
      tr_ratio: 2.1,
      t_leaf: 23.4,
      rtr: 2.05,
    },
  },
  {
    id: 'mild_gen1',
    label: '경미 영양생장 (GEN_1)',
    summary: '줄기 굵기·드라이백이 약한 영양 편향(+0.25) → 생식생장 1단계 유도',
    input: {
      stem_diameter: 12.9,
      st_stem_diameter: 11.0,
      transpiration_daily: 4.2,
      st_transpiration_daily: 3.6,
      night_dryback_pct: 9.2,
      truss_dist_cm: 19.0,
      leaf_posture_code: 'UP',
      leaf_spad: 46.8,
      cum_pn_daily: 0.92,
      n_supply_daily: 1.12,
      cwsi: 0.24,
      tr_index: 1.5,
      current_stage: 'STANDBY',
      st_t_day: 24.0,
      st_t_night: 16.0,
      st_vwc: 65.0,
      st_night_dryback_pct: 12.0,
      st_feed_ec: 2.4,
      st_screen1_pct: 0.0,
      st_screen2_pct: 0.0,
    },
    ext: {
      s_stage_idx: 6,
      p_period_idx: 2,
      t_day: 24.0,
      t_night: 16.8,
      dif_temp: 7.2,
      vwc: 68.4,
      feed_ec: 2.3,
      drain_ec: 2.8,
      dli_daily: 18.2,
      co2_ppm: 720,
      irr_vol_daily: 2.65,
      tr_ratio: 1.95,
      t_leaf: 23.8,
      rtr: 2.15,
    },
  },
  {
    id: 'dwarf_veg2',
    label: '초세 왜화 경보 (VEG_2)',
    summary: '가는 줄기(8.0mm)·과건조 드라이백(21.5%)·정단 잎말림 → 영양생장 2단계',
    input: {
      stem_diameter: 8.0,
      st_stem_diameter: 11.0,
      transpiration_daily: 2.4,
      st_transpiration_daily: 3.6,
      night_dryback_pct: 21.5,
      truss_dist_cm: 13.2,
      leaf_posture_code: 'CURL',
      leaf_spad: 34.2,
      cum_pn_daily: 1.38,
      n_supply_daily: 0.95,
      cwsi: 0.48,
      tr_index: 2.15,
      current_stage: 'STANDBY',
      st_t_day: 24.0,
      st_t_night: 16.0,
      st_vwc: 65.0,
      st_night_dryback_pct: 12.0,
      st_feed_ec: 2.4,
      st_screen1_pct: 0.0,
      st_screen2_pct: 0.0,
    },
    ext: {
      s_stage_idx: 6,
      p_period_idx: 3,
      t_day: 25.8,
      t_night: 14.2,
      dif_temp: 11.6,
      vwc: 56.2,
      feed_ec: 3.0,
      drain_ec: 4.3,
      dli_daily: 23.6,
      co2_ppm: 640,
      irr_vol_daily: 1.9,
      tr_ratio: 2.35,
      t_leaf: 27.1,
      rtr: 2.65,
    },
  },
  {
    id: 'guardrail_override',
    label: '안전 가드레일 개입 (CWSI)',
    summary: 'CWSI 0.64 >= 0.60 또는 TR Index >= 2.50 발동 → VEG_1 강제 완화',
    input: {
      stem_diameter: 11.6,
      st_stem_diameter: 11.0,
      transpiration_daily: 3.7,
      st_transpiration_daily: 3.6,
      night_dryback_pct: 14.5,
      truss_dist_cm: 16.4,
      leaf_posture_code: 'CURL',
      leaf_spad: 41.0,
      cum_pn_daily: 1.15,
      n_supply_daily: 1.05,
      cwsi: 0.64,
      tr_index: 2.62,
      current_stage: 'GEN_1',
      st_t_day: 24.0,
      st_t_night: 16.0,
      st_vwc: 65.0,
      st_night_dryback_pct: 12.0,
      st_feed_ec: 2.4,
      st_screen1_pct: 0.0,
      st_screen2_pct: 0.0,
    },
    ext: {
      s_stage_idx: 6,
      p_period_idx: 3,
      t_day: 27.4,
      t_night: 15.8,
      dif_temp: 11.6,
      vwc: 58.0,
      feed_ec: 2.8,
      drain_ec: 4.1,
      dli_daily: 25.4,
      co2_ppm: 610,
      irr_vol_daily: 2.1,
      tr_ratio: 2.62,
      t_leaf: 29.3,
      rtr: 2.7,
    },
  },
  {
    id: 'termination_standby',
    label: 'C/N 복귀 · 조향 종료 (STANDBY)',
    summary: 'GEN_1 진행 중 C/N율(1.02) 정상 밴드 복귀 & |GBI| < 0.20 → STANDBY 전환',
    input: {
      stem_diameter: 11.3,
      st_stem_diameter: 11.0,
      transpiration_daily: 3.7,
      st_transpiration_daily: 3.6,
      night_dryback_pct: 12.4,
      truss_dist_cm: 17.5,
      leaf_posture_code: 'FLAT',
      leaf_spad: 43.0,
      cum_pn_daily: 1.02,
      n_supply_daily: 1.0,
      cwsi: 0.21,
      tr_index: 1.48,
      current_stage: 'GEN_1',
      st_t_day: 24.0,
      st_t_night: 16.0,
      st_vwc: 65.0,
      st_night_dryback_pct: 12.0,
      st_feed_ec: 2.4,
      st_screen1_pct: 0.0,
      st_screen2_pct: 0.0,
    },
    ext: {
      s_stage_idx: 6,
      p_period_idx: 2,
      t_day: 24.0,
      t_night: 16.0,
      dif_temp: 8.0,
      vwc: 65.0,
      feed_ec: 2.4,
      drain_ec: 3.0,
      dli_daily: 19.0,
      co2_ppm: 750,
      irr_vol_daily: 2.5,
      tr_ratio: 1.48,
      t_leaf: 23.6,
      rtr: 2.3,
    },
  },
];

export interface SimulationStepRecord {
  day: number;
  gbi_score: number;
  cn_ratio: number;
  steering_stage: SteeringStage;
  steering_active: 0 | 1;
  stem_diameter: number;
  night_dryback_pct: number;
  cwsi: number;
  tr_index: number;
  st_vwc: number;
  st_feed_ec: number;
  reason: string;
}

/**
 * 폐루프 1일 경과 시뮬레이션: 처방된 5대 레버(st_*)가 다음 날 생육·대사·C/N율에 미치는 생리적 수렴 반응 계산
 */
export function simulateNextDayStep(
  prevInput: SteeringInput,
  prevExt: ExtendedTelemetryContext,
  prevEval: SteeringEvaluationResult,
): { nextInput: SteeringInput; nextExt: ExtendedTelemetryContext } {
  const { levers, steering_stage } = prevEval;

  // 처방 강도에 따른 생리적 반응 계수
  const stemDrift =
    steering_stage === 'GEN_2'
      ? -0.45
      : steering_stage === 'GEN_1'
        ? -0.25
        : steering_stage === 'VEG_2'
          ? 0.45
          : steering_stage === 'VEG_1'
            ? 0.25
            : (prevInput.st_stem_diameter - prevInput.stem_diameter) * 0.25;

  const nextStem = roundTo(
    Math.max(6.5, Math.min(16.0, prevInput.stem_diameter + stemDrift + (prevInput.st_stem_diameter - prevInput.stem_diameter) * 0.14)),
    2,
  );

  // 야간 드라이백은 목표 st_night_dryback_pct 방향으로 45% 수렴
  const nextDryback = roundTo(
    prevInput.night_dryback_pct + (levers.st_night_dryback_pct - prevInput.night_dryback_pct) * 0.45,
    2,
  );

  // 증산량 수렴
  const transpTarget = prevInput.st_transpiration_daily;
  const transpMove =
    steering_stage === 'GEN_2' || steering_stage === 'GEN_1'
      ? (transpTarget - prevInput.transpiration_daily) * 0.35
      : (transpTarget - prevInput.transpiration_daily) * 0.35;
  const nextTransp = roundTo(Math.max(0.8, prevInput.transpiration_daily + transpMove), 2);

  // 화방거리·SPAD 수렴
  const nextTruss = roundTo(
    prevInput.truss_dist_cm + (17.5 - prevInput.truss_dist_cm) * 0.28,
    2,
  );
  const nextSpad = roundTo(
    prevInput.leaf_spad + (42.5 - prevInput.leaf_spad) * 0.25,
    1,
  );
  let nextPosture: LeafPostureCode = prevInput.leaf_posture_code;
  if (Math.abs(nextTruss - 17.5) < 1.6 && nextDryback >= 9.0 && nextDryback <= 15.5) {
    nextPosture = 'FLAT';
  }

  // C/N율 재배치 반응:
  // GEN 단계에서는 광합성 동화/탄수화물 전류 강화 및 EC 상향·관수 억제로 C/N 균형(1.0) 방향 이동
  // VEG 단계에서는 EC 하향·관수 증가·차광으로 질소/수분 공급 균형 회복
  const cnTarget = 1.0;
  const nextCumPn = roundTo(
    prevInput.cum_pn_daily + (1.05 - prevInput.cum_pn_daily) * 0.32,
    3,
  );
  const desiredSupply = nextCumPn / cnTarget;
  const nextNSupply = roundTo(
    Math.max(0.3, prevInput.n_supply_daily + (desiredSupply - prevInput.n_supply_daily) * 0.38),
    3,
  );

  // 안전 가드레일(CWSI, TR Index) 회복
  const cwsiRelief = steering_stage === 'VEG_1' || steering_stage === 'VEG_2' ? -0.11 : -0.02;
  const nextCwsi = roundTo(Math.max(0.18, Math.min(0.85, prevInput.cwsi + cwsiRelief + (0.24 - prevInput.cwsi) * 0.2)), 2);
  const nextTrIndex = roundTo(Math.max(1.1, Math.min(3.2, prevInput.tr_index + (1.5 - prevInput.tr_index) * 0.35)), 2);

  const nextInput: SteeringInput = {
    ...prevInput,
    stem_diameter: nextStem,
    transpiration_daily: nextTransp,
    night_dryback_pct: nextDryback,
    truss_dist_cm: nextTruss,
    leaf_posture_code: nextPosture,
    leaf_spad: nextSpad,
    cum_pn_daily: nextCumPn,
    n_supply_daily: nextNSupply,
    cwsi: nextCwsi,
    tr_index: nextTrIndex,
    current_stage: steering_stage,
  };

  const nextVwc = roundTo(prevExt.vwc + (levers.st_vwc - prevExt.vwc) * 0.55, 1);
  const nextTDay = roundTo(prevExt.t_day + (levers.st_t_day - prevExt.t_day) * 0.6, 1);
  const nextTNight = roundTo(prevExt.t_night + (levers.st_t_night - prevExt.t_night) * 0.6, 1);

  const nextExt: ExtendedTelemetryContext = {
    ...prevExt,
    t_day: nextTDay,
    t_night: nextTNight,
    dif_temp: roundTo(nextTDay - nextTNight, 2),
    vwc: nextVwc,
    feed_ec: levers.st_feed_ec,
    drain_ec: roundTo(levers.st_feed_ec + 0.55, 2),
    screen1_pct: levers.st_screen1_pct,
    screen2_pct: levers.st_screen2_pct,
    tr_ratio: nextTrIndex,
    t_leaf: roundTo(nextTDay - 0.5 + (nextCwsi - 0.2) * 4.2, 1),
  };

  return { nextInput, nextExt };
}

export interface VariableCodeItem {
  category: '진단 (4.2.1)' | '처방 레버 (4.2.2)' | 'C/N 및 상태 (4.2.3)';
  actualCode: string;
  targetCode: string;
  labelKo: string;
  unit: string;
  description: string;
}

export const STANDARD_VARIABLE_REGISTRY: VariableCodeItem[] = [
  // 진단
  { category: '진단 (4.2.1)', actualCode: 'gbi_score', targetCode: 'st_gbi_score', labelKo: '통합 생육 균형 지수 (GBI)', unit: 'score (-0.5~+0.5)', description: '0.30*D + 0.25*T + 0.25*W + 0.10*A + 0.10*C 가중합' },
  { category: '진단 (4.2.1)', actualCode: 'stem_diameter', targetCode: 'st_stem_diameter', labelKo: '줄기 직경 (D)', unit: 'mm', description: '생장점 아래 15~20cm 부위 줄기 두께 (수확기 적정 10~12mm)' },
  { category: '진단 (4.2.1)', actualCode: 'gbi_stem_score', targetCode: '-', labelKo: '줄기 직경 편차 점수', unit: 'score', description: '_score_ratio_deviation(stem_diameter, st_stem_diameter)' },
  { category: '진단 (4.2.1)', actualCode: 'truss_dist_cm', targetCode: 'st_truss_dist_cm', labelKo: '생장점~개화화방 거리', unit: 'cm', description: '적정 15~20cm (>20 영양/도장, <14 생식/왜화)' },
  { category: '진단 (4.2.1)', actualCode: 'leaf_posture_code', targetCode: 'st_leaf_posture_code', labelKo: '상부 엽자세 코드', unit: 'UP/FLAT/CURL', description: '상부 엽각 형태 (UP:+0.25, FLAT:0.0, CURL:-0.25)' },
  { category: '진단 (4.2.1)', actualCode: 'gbi_truss_leaf_score', targetCode: '-', labelKo: '화방·엽자세 통합 점수 (A)', unit: 'score', description: '_score_truss_and_leaf 평균 산출값' },
  { category: '진단 (4.2.1)', actualCode: 'leaf_spad', targetCode: 'st_leaf_spad', labelKo: '엽색도 / SPAD (C)', unit: 'SPAD', description: '엽록소·질소 상태 (적정 40~45)' },
  { category: '진단 (4.2.1)', actualCode: 'gbi_spad_score', targetCode: '-', labelKo: 'SPAD 점수', unit: 'score', description: '_score_spad(leaf_spad)' },
  { category: '진단 (4.2.1)', actualCode: 'transpiration_daily', targetCode: 'st_transpiration_daily', labelKo: '일일 증산량 (T)', unit: 'L/m²·d', description: '[관수량 - 배액량] 및 VPD·로드셀 감모 연동' },
  { category: '진단 (4.2.1)', actualCode: 'gbi_transp_score', targetCode: '-', labelKo: '일일 증산량 편차 점수', unit: 'score', description: '_score_ratio_deviation(transpiration_daily, st_transpiration_daily)' },
  { category: '진단 (4.2.1)', actualCode: 'night_dryback_pct', targetCode: 'st_night_dryback_pct', labelKo: '야간 드라이백 (W)', unit: '%', description: '마감 관수~익일 첫 관수 전 슬래브 무게 감소율 (적정 10~14%)' },
  { category: '진단 (4.2.1)', actualCode: 'gbi_dryback_score', targetCode: '-', labelKo: '야간 드라이백 점수', unit: 'score', description: '_score_dryback(night_dryback_pct)' },
  // 처방
  { category: '처방 레버 (4.2.2)', actualCode: 'dif_temp', targetCode: 'st_dif_temp', labelKo: '주야간 온도차 (DIF)', unit: '°C', description: 't_day - t_night 기반 절간·생식/영양 균형 조향' },
  { category: '처방 레버 (4.2.2)', actualCode: 't_day', targetCode: 'st_t_day', labelKo: '주간 목표 온도', unit: '°C', description: '광합성·증산 활성 주간 온도 설정값' },
  { category: '처방 레버 (4.2.2)', actualCode: 't_night', targetCode: 'st_t_night', labelKo: '야간 목표 온도', unit: '°C', description: '동화산물 전류·호흡 소모 억제용 야간 온도' },
  { category: '처방 레버 (4.2.2)', actualCode: 'vwc', targetCode: 'st_vwc', labelKo: '배지 함수율 (WC)', unit: '%', description: '락울 배지 내 체적수분함량 목표치' },
  { category: '처방 레버 (4.2.2)', actualCode: 'feed_ec', targetCode: 'st_feed_ec', labelKo: '급액 농도 (EC)', unit: 'dS/m', description: '삼투압·근권 수분 흡수 저항 조절용 급액 EC' },
  { category: '처방 레버 (4.2.2)', actualCode: 'drain_ec', targetCode: 'st_drain_ec', labelKo: '배액 농도 (EC)', unit: 'dS/m', description: '근권 집적 염류 모니터링 배액 EC' },
  { category: '처방 레버 (4.2.2)', actualCode: 'screen1_pct', targetCode: 'st_screen1_pct', labelKo: '1차 보온/차광 스크린', unit: '%', description: '야간 보온·방사냉각 제어 개폐율' },
  { category: '처방 레버 (4.2.2)', actualCode: 'screen2_pct', targetCode: 'st_screen2_pct', labelKo: '2차 산광/차광 스크린', unit: '%', description: '강광 스트레스·초세 완화용 산광 스크린' },
  { category: '처방 레버 (4.2.2)', actualCode: 'rtr', targetCode: 'st_rtr', labelKo: 'RTR (광온도비)', unit: '°C·d/MJ', description: '적산일사량 대비 24시간 평균온도 비율' },
  // C/N 및 상태
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'cn_ratio', targetCode: 'st_cn_ratio', labelKo: '정규화 C/N 지수', unit: 'ratio', description: 'cum_pn_daily / n_supply_daily (기준 1.0, 정상 밴드 0.90~1.10)' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'cum_pn_daily', targetCode: 'st_cum_pn_daily', labelKo: '일일 광합성 적산값', unit: 'index', description: '광량·CO2·엽온 기반 일일 탄소 동화 적산 지수' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'dli_daily', targetCode: 'st_dli_daily', labelKo: '일일 적산광량 (DLI)', unit: 'mol/m²·d', description: 'DLI 컷오프 및 광합성 잠재량 판별 지표' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'co2_ppm', targetCode: 'st_co2_ppm', labelKo: '시설 내 CO2 농도', unit: 'ppm', description: '광합성 속도 및 Dynamic LSP 보정 인자' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'n_supply_daily', targetCode: 'st_n_supply_daily', labelKo: '일일 질소 유입 지수', unit: 'index', description: '당일 관수량·급액 EC 기반 조향 제어용 유입 지수 (실제 화학적 N과 구분)' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'irr_vol_daily', targetCode: 'st_irr_vol_daily', labelKo: '일일 총 관수량', unit: 'L/m²·d', description: '배지 함수율·드라이백·질소 유입 연동 관수량' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'steering_stage', targetCode: 'st_steering_stage', labelKo: '자율 조향 처방 단계', unit: 'enum', description: 'STANDBY, GEN_1, GEN_2, VEG_1, VEG_2' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'steering_active', targetCode: 'st_steering_active', labelKo: '조향 활성 플래그', unit: '0 / 1', description: '자율 처방 개입 활성 여부 (0: 대기, 1: 처방 중)' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'tr_ratio', targetCode: 'st_tr_ratio', labelKo: 'T/R 비율 (증산/근권비)', unit: 'ratio', description: '지상부 증산 부하 대 근권 흡수 균형 비율' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'tr_index', targetCode: 'st_tr_index', labelKo: 'T/R 스트레스 지수', unit: 'index', description: '안전 인터락 기준 (>= 2.50 시 VEG_1 강제 전환)' },
  { category: 'C/N 및 상태 (4.2.3)', actualCode: 'cwsi', targetCode: 'st_cwsi', labelKo: '작물 수분 스트레스 지수', unit: '0.00~1.00', description: '적외선 엽온 기반 스트레스 지수 (>= 0.60 시 VEG_1 강제 전환)' },
];

export const PYTHON_ENGINE_SOURCE = `from dataclasses import dataclass
from typing import Dict, Any


@dataclass
class SteeringInput:
    # 4.2.1 진단 지표 실측/연산값
    stem_diameter: float
    st_stem_diameter: float = 11.0
    transpiration_daily: float = 0.0
    st_transpiration_daily: float = 0.0
    night_dryback_pct: float = 12.0
    truss_dist_cm: float = 17.5
    leaf_posture_code: str = "FLAT"  # FLAT, UP, CURL
    leaf_spad: float = 42.5

    # 4.2.3 C/N율 및 안전 가드레일 입력
    cum_pn_daily: float = 1.0
    n_supply_daily: float = 1.0
    cwsi: float = 0.25
    tr_index: float = 1.5
    current_stage: str = "STANDBY"  # STANDBY, GEN_1, GEN_2, VEG_1, VEG_2

    # 4.2.2 기준 레시피 (9S-9P 기본값)
    st_t_day: float = 24.0
    st_t_night: float = 16.0
    st_vwc: float = 65.0
    st_night_dryback_pct: float = 12.0
    st_feed_ec: float = 2.4
    st_screen1_pct: float = 0.0
    st_screen2_pct: float = 0.0


def _score_ratio_deviation(actual: float, target: float) -> float:
    """목표 대비 편차율(%)을 -0.5 ~ +0.5 점수로 환산"""
    if target <= 0:
        return 0.0
    dev = (actual - target) / target
    if dev > 0.25:
        return 0.50
    if dev > 0.15:
        return 0.25
    if dev >= -0.10:
        return 0.0
    if dev >= -0.25:
        return -0.25
    return -0.50


def _score_dryback(dryback_pct: float) -> float:
    """야간 드라이백(%) 기반 점수 (-0.5: 과건조/생식, +0.5: 과습/영양)"""
    if dryback_pct < 5.0:
        return 0.50
    if dryback_pct < 10.0:
        return 0.25
    if dryback_pct <= 15.0:
        return 0.0
    if dryback_pct <= 20.0:
        return -0.25
    return -0.50


def _score_truss_and_leaf(
    truss_dist_cm: float,
    leaf_posture_code: str,
) -> float:
    """화방 거리(cm) 및 상부 엽자세 코드 기반 점수"""
    if truss_dist_cm > 20.0:
        dist_score = 0.50
    elif truss_dist_cm >= 15.0:
        dist_score = 0.0
    elif truss_dist_cm >= 14.0:
        dist_score = -0.25
    else:
        dist_score = -0.50

    posture = (leaf_posture_code or "FLAT").upper()
    posture_map = {"UP": 0.25, "FLAT": 0.0, "CURL": -0.25}
    posture_score = posture_map.get(posture, 0.0)
    raw = (dist_score + posture_score) / 2.0
    return max(-0.50, min(0.50, round(raw, 4)))


def _score_spad(spad: float) -> float:
    """SPAD(엽록소/질소 상태) 기반 점수"""
    if spad >= 51.0:
        return 0.50
    if spad >= 46.0:
        return 0.25
    if spad >= 40.0:
        return 0.0
    if spad >= 35.0:
        return -0.25
    return -0.50


def evaluate_crop_steering(inp: SteeringInput) -> Dict[str, Any]:
    """4.2.1 진단 -> 4.2.3 C/N 종료·강도 판정 -> 4.2.2 5대 레버 처방 산출"""
    d_score = _score_ratio_deviation(
        inp.stem_diameter,
        inp.st_stem_diameter,
    )
    t_score = _score_ratio_deviation(
        inp.transpiration_daily,
        inp.st_transpiration_daily,
    )
    w_score = _score_dryback(inp.night_dryback_pct)
    a_score = _score_truss_and_leaf(
        inp.truss_dist_cm,
        inp.leaf_posture_code,
    )
    c_score = _score_spad(inp.leaf_spad)

    # 4.2.1 GBI = 0.30*D + 0.25*T + 0.25*W + 0.10*A + 0.10*C
    gbi_score = round(
        0.30 * d_score
        + 0.25 * t_score
        + 0.25 * w_score
        + 0.10 * a_score
        + 0.10 * c_score,
        4,
    )

    # 4.2.3 정규화 C/N 지수 (기준 1.0, 정상 밴드 0.90 ~ 1.10)
    denom = max(inp.n_supply_daily, 1e-6)
    cn_ratio = round(inp.cum_pn_daily / denom, 4)
    cn_balanced = 0.90 <= cn_ratio <= 1.10

    # 안전 가드레일 체크
    stress_override = (inp.cwsi >= 0.60) or (inp.tr_index >= 2.50)

    # 처방 단계 결정 및 종료 판정
    if stress_override:
        stage = "VEG_1"
        steering_active = 1
        reason = "안전 가드레일(CWSI/TR) 발동: 과도한 생식·건조 스트레스 완화"
    elif (
        inp.current_stage != "STANDBY"
        and cn_balanced
        and abs(gbi_score) < 0.20
    ):
        stage = "STANDBY"
        steering_active = 0
        reason = (
            f"C/N율({cn_ratio}) 정상 밴드(0.90~1.10) 복귀 및 "
            "GBI 안정화로 조향 종료"
        )
    else:
        if gbi_score >= 0.40:
            stage = "GEN_2"
            steering_active = 1
            reason = "영양생장 과잉(GBI >= +0.40) -> 생식생장 2단계 유도"
        elif gbi_score >= 0.20:
            stage = "GEN_1"
            steering_active = 1
            reason = "영양생장 경미(GBI >= +0.20) -> 생식생장 1단계 유도"
        elif gbi_score <= -0.40:
            stage = "VEG_2"
            steering_active = 1
            reason = "생식생장 과잉(GBI <= -0.40) -> 영양생장 2단계 유도"
        elif gbi_score <= -0.20:
            stage = "VEG_1"
            steering_active = 1
            reason = "생식생장 경미(GBI <= -0.20) -> 영양생장 1단계 유도"
        else:
            stage = "STANDBY"
            steering_active = 0
            reason = "GBI 균형 구간 내 유지"

    # 4.2.2 5대 조향 레버 목표치 산출
    st_t_day = inp.st_t_day
    st_t_night = inp.st_t_night
    st_vwc = inp.st_vwc
    st_dryback = inp.st_night_dryback_pct
    st_feed_ec = inp.st_feed_ec
    st_screen2 = inp.st_screen2_pct

    if stage == "GEN_1":
        st_vwc = max(55.0, inp.st_vwc - 3.0)
        st_dryback = max(inp.st_night_dryback_pct, 12.0)
        st_feed_ec = round(inp.st_feed_ec + 0.1, 2)
    elif stage == "GEN_2":
        st_t_night = min(inp.st_t_night, 14.0)
        st_vwc = 60.0
        st_dryback = 13.5
        st_feed_ec = round(inp.st_feed_ec + 0.6, 2)
    elif stage == "VEG_1":
        st_t_night = max(inp.st_t_night, 16.5)
        st_vwc = min(75.0, max(inp.st_vwc, 68.0))
        st_dryback = 6.0
        st_feed_ec = round(max(1.0, inp.st_feed_ec - 0.2), 2)
        st_screen2 = max(inp.st_screen2_pct, 20.0)
    elif stage == "VEG_2":
        st_t_day = 24.0
        st_t_night = 17.5
        st_vwc = 72.0
        st_dryback = 4.5
        st_feed_ec = round(max(1.0, inp.st_feed_ec - 0.4), 2)
        st_screen2 = max(inp.st_screen2_pct, 30.0)

    st_dif_temp = round(st_t_day - st_t_night, 2)

    return {
        "scores": {
            "gbi_stem_score": d_score,
            "gbi_transp_score": t_score,
            "gbi_dryback_score": w_score,
            "gbi_truss_leaf_score": a_score,
            "gbi_spad_score": c_score,
        },
        "gbi_score": gbi_score,
        "st_gbi_score": 0.0,
        "cn_ratio": cn_ratio,
        "st_cn_ratio": 1.0,
        "steering_stage": stage,
        "steering_active": steering_active,
        "reason": reason,
        "levers": {
            "st_t_day": st_t_day,
            "st_t_night": st_t_night,
            "st_dif_temp": st_dif_temp,
            "st_vwc": st_vwc,
            "st_night_dryback_pct": st_dryback,
            "st_feed_ec": st_feed_ec,
            "st_screen1_pct": inp.st_screen1_pct,
            "st_screen2_pct": st_screen2,
        },
    }`;
