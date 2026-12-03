export interface WeeklySwingRow {
  week: number;
  yield_kg_m2: number;
  dli_avg: number;
  t24_avg: number;
  fruit_load: number;
  pn_daily: number;
  tr_index: number;
  fli: number;
  fruit_weight_g: number;
  rtr: number;
}

export interface SwingSeriesPoint extends WeeklySwingRow {
  ma_3w: number;
  swing_index_pct: number;
  swing_status: 'PEAK (+20% 초과)' | 'DROP (-20% 미만)' | 'NORMAL (±20% 이내)';
}

export interface LagWindowRow {
  window: string;
  sample_weeks: number;
  dli_avg: number;
  t24_avg: number;
  fruit_load: number;
  pn_daily: number;
  tr_index: number;
}

export interface BottleneckStageRow {
  step: string;
  status: '정상' | '병목';
  detail: string;
}

export interface PearsonCorrelationRow {
  variable: keyof WeeklySwingRow;
  label: string;
  r_concurrent: number;
  r_lag: number;
  abs_max_r: number;
}

export interface ShortTermForecastRow {
  forecast_week: number;
  source_lag_week: number;
  predicted_yield_kg_m2: number;
  predicted_swing_pct: number;
  risk_level: string;
  direction: string;
}

export interface SeasonSeriesPoint {
  week: number;
  yield_kg_m2: number;
  type: '실측' | '전망';
}

export interface SwingDashboardResult {
  swing_df: SwingSeriesPoint[];
  latest_week: number;
  latest_yield: number;
  latest_ma3w: number;
  latest_swing_pct: number;
  latest_status: string;
  lag_windows: LagWindowRow[];
  bottleneck: {
    primary_bottleneck: string;
    stages: BottleneckStageRow[];
  };
  correlations: PearsonCorrelationRow[];
  forecast: {
    short_term: ShortTermForecastRow[];
    season_series: SeasonSeriesPoint[];
    ytd_yield_kg_m2: number;
    remaining_yield_kg_m2: number;
    projected_total_kg_m2: number;
    target_season_kg_m2: number;
    attainment_pct: number;
    buffering_guidance: string;
  };
}

export interface SwingAnalysisConfig {
  swing_threshold_pct: number;
  ma_window: number;
  target_weekly_yield: number;
  target_fruit_weight_g: number;
  target_pn_daily: number;
  season_total_weeks: number;
}

export const DEFAULT_SWING_CONFIG: SwingAnalysisConfig = {
  swing_threshold_pct: 20.0,
  ma_window: 3,
  target_weekly_yield: 1.45,
  target_fruit_weight_g: 170.0,
  target_pn_daily: 1.0,
  season_total_weeks: 52,
};

function roundTo(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * f) / f;
}

export function generateSampleWeeklyData(numWeeks = 32): WeeklySwingRow[] {
  const rows: WeeklySwingRow[] = [];
  for (let w = 1; w <= numWeeks; w++) {
    const phase = (w - 4) * 0.65;
    const dli = 18.5 + 4.2 * Math.sin(phase) - 0.08 * Math.max(0, w - 22);
    const t24 = 20.2 + 1.4 * Math.sin(phase + 0.4);
    const rtr = roundTo(t24 / Math.max(dli * 0.48, 1.0), 3);

    const fli = 1.0 + 0.24 * Math.sin(phase - 0.2);
    const fruit_load = 42.0 * fli;
    const pn_daily = roundTo(0.98 + 0.18 * Math.sin(phase + 0.2), 3);
    const tr_index = roundTo(1.55 + 0.55 * Math.cos(phase), 3);

    let lagFactor: number;
    if (rows.length >= 7) {
      const ref = rows[rows.length - 7];
      lagFactor =
        0.5 * (ref.fli - 1.0) +
        0.35 * (ref.pn_daily - 1.0) +
        0.15 * ((ref.dli_avg - 18.5) / 18.5);
    } else {
      lagFactor = 0.06 * Math.sin(w * 0.5);
    }

    const yieldVal = Math.max(0.65, 1.42 * (1.0 + lagFactor));
    const fruitWt = Math.max(125.0, 170.0 * (1.0 - 0.16 * (fli - 1.0)));

    rows.push({
      week: w,
      yield_kg_m2: roundTo(yieldVal, 3),
      dli_avg: roundTo(dli, 2),
      t24_avg: roundTo(t24, 2),
      fruit_load: roundTo(fruit_load, 1),
      pn_daily,
      tr_index,
      fli: roundTo(fli, 3),
      fruit_weight_g: roundTo(fruitWt, 1),
      rtr,
    });
  }
  return rows;
}

export function parseWeeklyCsv(csvText: string): WeeklySwingRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV 파일에 헤더와 최소 1개 이상의 데이터 행이 필요합니다.');
  }
  const headers = lines[0].split(',').map((h) => h.trim());
  const required: (keyof WeeklySwingRow)[] = [
    'week',
    'yield_kg_m2',
    'dli_avg',
    't24_avg',
    'fruit_load',
    'pn_daily',
    'tr_index',
    'fli',
    'fruit_weight_g',
    'rtr',
  ];
  const missing = required.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    throw new Error(`필수 컬럼 누락: ${missing.join(', ')}`);
  }

  const rows: WeeklySwingRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',').map((v) => v.trim());
    if (parts.length < headers.length) continue;
    const obj: Record<string, number> = {};
    headers.forEach((h, idx) => {
      obj[h] = Number(parts[idx]);
    });
    if (Number.isNaN(obj.week) || Number.isNaN(obj.yield_kg_m2)) continue;
    rows.push({
      week: Math.round(obj.week),
      yield_kg_m2: obj.yield_kg_m2,
      dli_avg: obj.dli_avg || 0,
      t24_avg: obj.t24_avg || 0,
      fruit_load: obj.fruit_load || 0,
      pn_daily: obj.pn_daily || 0,
      tr_index: obj.tr_index || 0,
      fli: obj.fli || 0,
      fruit_weight_g: obj.fruit_weight_g || 0,
      rtr: obj.rtr || 0,
    });
  }
  rows.sort((a, b) => a.week - b.week);
  if (rows.length === 0) {
    throw new Error('유효한 수치 데이터 행이 없습니다.');
  }
  return rows;
}

export function weeklyRowsToCsv(rows: WeeklySwingRow[]): string {
  const header =
    'week,yield_kg_m2,dli_avg,t24_avg,fruit_load,pn_daily,tr_index,fli,fruit_weight_g,rtr';
  const body = rows.map((r) =>
    [
      r.week,
      r.yield_kg_m2,
      r.dli_avg,
      r.t24_avg,
      r.fruit_load,
      r.pn_daily,
      r.tr_index,
      r.fli,
      r.fruit_weight_g,
      r.rtr,
    ].join(','),
  );
  return [header, ...body].join('\n');
}

function safePearson(xs: number[], ys: number[]): number {
  if (xs.length < 4 || xs.length !== ys.length) return 0.0;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX < 1e-12 || denY < 1e-12) return 0.0;
  return roundTo(num / Math.sqrt(denX * denY), 4);
}

export function evaluateSwingDashboard(
  rows: WeeklySwingRow[],
  cfg: SwingAnalysisConfig = DEFAULT_SWING_CONFIG,
  lagWeeks = 7,
): SwingDashboardResult {
  const sorted = [...rows].sort((a, b) => a.week - b.week);

  // 1. 3주 이동평균 & ±20% 스윙 지수(%)
  const swing_df: SwingSeriesPoint[] = sorted.map((row, idx) => {
    const lo = Math.max(0, idx - cfg.ma_window + 1);
    const slice = sorted.slice(lo, idx + 1);
    const ma3 =
      slice.reduce((acc, item) => acc + item.yield_kg_m2, 0) / slice.length;
    const swingPct =
      ma3 > 0 ? roundTo(((row.yield_kg_m2 - ma3) / ma3) * 100.0, 2) : 0.0;
    const swing_status: SwingSeriesPoint['swing_status'] =
      swingPct >= cfg.swing_threshold_pct
        ? 'PEAK (+20% 초과)'
        : swingPct <= -cfg.swing_threshold_pct
          ? 'DROP (-20% 미만)'
          : 'NORMAL (±20% 이내)';

    return {
      ...row,
      ma_3w: roundTo(ma3, 3),
      swing_index_pct: swingPct,
      swing_status,
    };
  });

  const targetIdx = swing_df.length - 1;

  // 2. 1~4주 / 5~7주 / 8주 선행 구간 대조
  const windowDefs: [string, number, number][] = [
    ['1~4주 전 (비대·성숙기)', 1, 4],
    ['5~7주 전 (초기 비대·분열기)', 5, 7],
    ['8주 전 (개화·착과기)', 8, 8],
  ];

  const lag_windows: LagWindowRow[] = windowDefs.map(([label, lagS, lagE]) => {
    const lo = Math.max(0, targetIdx - lagE);
    const hi = Math.max(0, targetIdx - lagS + 1);
    const sub = swing_df.slice(lo, hi);
    const avg = (k: keyof WeeklySwingRow) =>
      sub.length > 0
        ? roundTo(sub.reduce((s, r) => s + r[k], 0) / sub.length, 3)
        : 0;
    return {
      window: label,
      sample_weeks: sub.length,
      dli_avg: avg('dli_avg'),
      t24_avg: avg('t24_avg'),
      fruit_load: avg('fruit_load'),
      pn_daily: avg('pn_daily'),
      tr_index: avg('tr_index'),
    };
  });

  // 3. 3단 병목 진단: 1단계(FLI·T/R) -> 2단계(단과중·Pn) -> 3단계(RTR)
  const lagLo = Math.max(0, targetIdx - 8);
  const lagHi = targetIdx >= 6 ? Math.max(1, targetIdx - 5) : targetIdx + 1;
  const lagSub = swing_df.slice(lagLo, lagHi);
  const cur = swing_df[targetIdx];
  const hasLag = lagSub.length > 0;
  const meanLag = (k: keyof WeeklySwingRow) =>
    hasLag
      ? lagSub.reduce((s, r) => s + r[k], 0) / lagSub.length
      : cur[k];

  const fliVal = meanLag('fli');
  const trVal = meanLag('tr_index');
  const wtVal = cur.fruit_weight_g;
  const pnVal = meanLag('pn_daily');
  const rtrVal = meanLag('rtr');

  const s1Bad = fliVal > 1.15 || fliVal < 0.85 || trVal >= 2.2 || trVal < 1.0;
  const wtDev = (wtVal - cfg.target_fruit_weight_g) / cfg.target_fruit_weight_g;
  const pnDev = (pnVal - cfg.target_pn_daily) / cfg.target_pn_daily;
  const s2Bad = Math.abs(wtDev) > 0.12 || pnDev < -0.15;
  const s3Bad = rtrVal > 2.4 || rtrVal < 1.9;

  const primary_bottleneck = s1Bad
    ? '1단계 병목 (FLI · T/R율 수분·착과 불균형)'
    : s2Bad
      ? '2단계 병목 (단과중 · 순광합성량 Pn 동화 불균형)'
      : s3Bad
        ? '3단계 병목 (RTR 광온도비 이탈)'
        : '병목 없음 (1~3단계 정상 균형)';

  const bottleneck = {
    primary_bottleneck,
    stages: [
      {
        step: '1단계 (FLI · T/R율)',
        status: (s1Bad ? '병목' : '정상') as '정상' | '병목',
        detail: `FLI ${fliVal.toFixed(2)} (적정 0.85~1.15) · T/R ${trVal.toFixed(2)}`,
      },
      {
        step: '2단계 (단과중 · Pn)',
        status: (s2Bad ? '병목' : '정상') as '정상' | '병목',
        detail: `단과중 ${wtVal.toFixed(1)}g (편차 ${(wtDev * 100).toFixed(1)}%) · Pn ${pnVal.toFixed(2)}`,
      },
      {
        step: '3단계 (RTR)',
        status: (s3Bad ? '병목' : '정상') as '정상' | '병목',
        detail: `RTR ${rtrVal.toFixed(2)} (적정 1.90~2.40)`,
      },
    ],
  };

  // 4. 피어슨 상관분석
  const features: [keyof WeeklySwingRow, string][] = [
    ['dli_avg', '누적광량 (DLI)'],
    ['t24_avg', '적산온도 (T24)'],
    ['fruit_load', '과일 부하량'],
    ['pn_daily', '순광합성량 (Pn)'],
    ['tr_index', 'T/R율'],
    ['fli', '착과부하 지수 (FLI)'],
    ['fruit_weight_g', '평균 단과중'],
    ['rtr', '광온도비 (RTR)'],
  ];

  const targetsAll = swing_df.map((r) => r.swing_index_pct);
  const correlations: PearsonCorrelationRow[] = features
    .map(([col, label]) => {
      const xs = swing_df.map((r) => r[col]);
      const r_concurrent = safePearson(targetsAll, xs);
      const lagTargets = targetsAll.slice(lagWeeks);
      const lagXs = xs.slice(0, Math.max(0, xs.length - lagWeeks));
      const r_lag = safePearson(lagTargets, lagXs);
      const dominant = Math.abs(r_lag) >= Math.abs(r_concurrent) ? r_lag : r_concurrent;
      return {
        variable: col,
        label,
        r_concurrent,
        r_lag,
        abs_max_r: roundTo(Math.abs(dominant), 4),
      };
    })
    .sort((a, b) => b.abs_max_r - a.abs_max_r);

  // 5. 4.8.2 향후 2~3주 단기 예측 및 잔여 시즌(52주) 전망
  const lastWeek = cur.week;
  const baseYield = cur.ma_3w > 0 ? cur.ma_3w : cfg.target_weekly_yield;

  const short_term: ShortTermForecastRow[] = ([1, 2, 3] as const).map((k) => {
    const leadLag = 8 - k;
    const refIdx = Math.max(0, swing_df.length - 1 - leadLag);
    const ref = swing_df[refIdx];
    const signal =
      0.55 * (ref.fli - 1.0) +
      0.3 * (ref.pn_daily - 1.0) +
      0.15 * ((ref.dli_avg - 18.5) / 18.5);
    const predYield = roundTo(Math.max(0.5, baseYield * (1.0 + signal)), 3);
    const predSwing = roundTo(((predYield - baseYield) / baseYield) * 100.0, 2);
    const risk_level =
      Math.abs(predSwing) >= cfg.swing_threshold_pct
        ? '위험 (±20% 초과)'
        : Math.abs(predSwing) >= 12.0
          ? '주의 (±12~20%)'
          : '안정 (±12% 미만)';
    const direction =
      predSwing > 12.0
        ? '급등 피크 우려'
        : predSwing < -12.0
          ? '급락 우려'
          : '균형 범위';

    return {
      forecast_week: lastWeek + k,
      source_lag_week: ref.week,
      predicted_yield_kg_m2: predYield,
      predicted_swing_pct: predSwing,
      risk_level,
      direction,
    };
  });

  const ytd_yield_kg_m2 = roundTo(
    swing_df.reduce((s, r) => s + r.yield_kg_m2, 0),
    2,
  );
  const season_series: SeasonSeriesPoint[] = swing_df.map((r) => ({
    week: r.week,
    yield_kg_m2: roundTo(r.yield_kg_m2, 3),
    type: '실측',
  }));

  let remainingSum = 0;
  let prevVal = cur.yield_kg_m2;
  for (let w = lastWeek + 1; w <= cfg.season_total_weeks; w++) {
    const offset = w - lastWeek;
    let wVal: number;
    if (offset <= 3) {
      wVal = short_term[offset - 1].predicted_yield_kg_m2;
    } else {
      const seasonCurve = 1.0 - 0.12 * Math.max(0, (w - 38) / 14.0);
      const targetW = cfg.target_weekly_yield * seasonCurve;
      wVal = roundTo(prevVal + (targetW - prevVal) * 0.35, 3);
    }
    prevVal = wVal;
    remainingSum += wVal;
    season_series.push({ week: w, yield_kg_m2: wVal, type: '전망' });
  }

  const remaining_yield_kg_m2 = roundTo(remainingSum, 2);
  const projected_total_kg_m2 = roundTo(ytd_yield_kg_m2 + remaining_yield_kg_m2, 2);
  const target_season_kg_m2 = roundTo(
    cfg.target_weekly_yield * cfg.season_total_weeks,
    2,
  );
  const attainment_pct = roundTo(
    (projected_total_kg_m2 / Math.max(target_season_kg_m2, 1e-6)) * 100.0,
    1,
  );

  const maxAbsPred = Math.max(
    ...short_term.map((s) => Math.abs(s.predicted_swing_pct)),
  );
  const avgPred =
    short_term.reduce((s, item) => s + item.predicted_swing_pct, 0) / 3.0;

  let buffering_guidance: string;
  if (maxAbsPred >= cfg.swing_threshold_pct && avgPred > 0) {
    buffering_guidance =
      '향후 2~3주 수확 급등(+20% 초과) 및 후속 착과 공백 위험: 초기 화방 적과(과실부하 분산)와 함께 야간 온도 소폭 상향·급액 EC 완화로 동화산물 연속 분배를 유도하세요.';
  } else if (maxAbsPred >= cfg.swing_threshold_pct && avgPred < 0) {
    buffering_guidance =
      '향후 2~3주 수확 급락(-20% 미만) 위험: 선행 착과 저하 구간 보상을 위해 1단계 VEG 완충 조향(VWC +3~5%, 야간 보온, RTR 하향)으로 착과 회복을 우선하세요.';
  } else {
    buffering_guidance = `단기 스윙 예측 최대 ${maxAbsPred.toFixed(1)}%로 안정 범위입니다. 현재 진단(${primary_bn_short(primary_bottleneck)})을 점검하며 표준 9S-9P 레시피를 유지하세요.`;
  }

  return {
    swing_df,
    latest_week: cur.week,
    latest_yield: cur.yield_kg_m2,
    latest_ma3w: cur.ma_3w,
    latest_swing_pct: cur.swing_index_pct,
    latest_status: cur.swing_status,
    lag_windows,
    bottleneck,
    correlations,
    forecast: {
      short_term,
      season_series,
      ytd_yield_kg_m2,
      remaining_yield_kg_m2,
      projected_total_kg_m2,
      target_season_kg_m2,
      attainment_pct,
      buffering_guidance,
    },
  };
}

function primary_bn_short(text: string): string {
  return text.split('(')[0].trim();
}
