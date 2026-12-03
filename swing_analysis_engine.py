from dataclasses import dataclass
from typing import Dict, Any, List
import math
import numpy as np
import pandas as pd


REQUIRED_COLUMNS = [
    "week",
    "yield_kg_m2",
    "dli_avg",
    "t24_avg",
    "fruit_load",
    "pn_daily",
    "tr_index",
    "fli",
    "fruit_weight_g",
    "rtr",
]


@dataclass
class SwingAnalysisConfig:
    swing_threshold_pct: float = 20.0
    ma_window: int = 3
    target_weekly_yield: float = 1.45
    target_fruit_weight_g: float = 170.0
    target_pn_daily: float = 1.00
    season_total_weeks: int = 52


def generate_sample_weekly_data(num_weeks: int = 32) -> pd.DataFrame:
    """4.8.1 / 4.8.2 검증용 주간 생육·환경 샘플 데이터 생성."""
    rows: List[Dict[str, Any]] = []
    for w in range(1, num_weeks + 1):
        phase = (w - 4) * 0.65
        dli = 18.5 + 4.2 * math.sin(phase) - 0.08 * max(0, w - 22)
        t24 = 20.2 + 1.4 * math.sin(phase + 0.4)
        rtr = round(t24 / max(dli * 0.48, 1.0), 3)

        # 착과 부하 및 FLI (6~8주 전 광량/온도 영향)
        fli = 1.00 + 0.24 * math.sin(phase - 0.2)
        fruit_load = 42.0 * fli
        pn_daily = round(0.98 + 0.18 * math.sin(phase + 0.2), 3)
        tr_index = round(1.55 + 0.55 * math.cos(phase), 3)

        # 6~8주 전 착과·광량 요인이 현재 수확량 스윙에 반영되도록 구성
        lag_idx = max(0, len(rows) - 7)
        if len(rows) >= 7:
            ref = rows[lag_idx]
            lag_factor = (
                0.50 * (ref["fli"] - 1.0)
                + 0.35 * (ref["pn_daily"] - 1.0)
                + 0.15 * ((ref["dli_avg"] - 18.5) / 18.5)
            )
        else:
            lag_factor = 0.06 * math.sin(w * 0.5)

        yield_val = max(0.65, 1.42 * (1.0 + lag_factor))
        fruit_wt = max(125.0, 170.0 * (1.0 - 0.16 * (fli - 1.0)))

        rows.append(
            {
                "week": w,
                "yield_kg_m2": round(yield_val, 3),
                "dli_avg": round(dli, 2),
                "t24_avg": round(t24, 2),
                "fruit_load": round(fruit_load, 1),
                "pn_daily": pn_daily,
                "tr_index": tr_index,
                "fli": round(fli, 3),
                "fruit_weight_g": round(fruit_wt, 1),
                "rtr": rtr,
            }
        )
    return pd.DataFrame(rows)


def normalize_weekly_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """업로드된 CSV 또는 샘플 데이터프레임을 표준 스키마로 정제."""
    work = df.copy()
    missing = [c for c in REQUIRED_COLUMNS if c not in work.columns]
    if missing:
        raise ValueError(f"필수 컬럼 누락: {', '.join(missing)}")
    for col in REQUIRED_COLUMNS:
        work[col] = pd.to_numeric(work[col], errors="coerce")
    work = work.dropna(subset=["week", "yield_kg_m2"]).copy()
    work["week"] = work["week"].astype(int)
    work = work.sort_values("week").reset_index(drop=True)
    return work


def compute_swing_series(
    df: pd.DataFrame,
    cfg: SwingAnalysisConfig,
) -> pd.DataFrame:
    """최근 3주 이동평균 대비 ±20% 기준 스윙 지수(%) 산출."""
    out = df.copy()
    out["ma_3w"] = (
        out["yield_kg_m2"]
        .rolling(window=cfg.ma_window, min_periods=1)
        .mean()
    )
    out["swing_index_pct"] = (
        (out["yield_kg_m2"] - out["ma_3w"])
        / out["ma_3w"].replace(0.0, np.nan)
    ) * 100.0
    out["swing_index_pct"] = out["swing_index_pct"].fillna(0.0).round(2)

    def _classify(val: float) -> str:
        if val >= cfg.swing_threshold_pct:
            return "PEAK (+20% 초과)"
        if val <= -cfg.swing_threshold_pct:
            return "DROP (-20% 미만)"
        return "NORMAL (±20% 이내)"

    out["swing_status"] = out["swing_index_pct"].apply(_classify)
    return out


def compute_lag_window_comparison(
    df: pd.DataFrame,
    target_idx: int,
) -> List[Dict[str, Any]]:
    """기준 주차(t) 대비 1~4주 / 5~7주 / 8주 선행 구간 환경·부하 대조."""
    metrics = ["dli_avg", "t24_avg", "fruit_load", "pn_daily", "tr_index"]
    windows = [
        ("1~4주 전 (비대·성숙기)", 1, 4),
        ("5~7주 전 (초기 비대·분열기)", 5, 7),
        ("8주 전 (개화·착과기)", 8, 8),
    ]
    results: List[Dict[str, Any]] = []
    for label, lag_start, lag_end in windows:
        lo = max(0, target_idx - lag_end)
        hi = max(0, target_idx - lag_start + 1)
        sub = df.iloc[lo:hi]
        entry: Dict[str, Any] = {"window": label, "sample_weeks": len(sub)}
        for m in metrics:
            entry[m] = round(float(sub[m].mean()), 3) if len(sub) > 0 else 0.0
        results.append(entry)
    return results


def diagnose_three_stage_bottleneck(
    df: pd.DataFrame,
    target_idx: int,
    cfg: SwingAnalysisConfig,
) -> Dict[str, Any]:
    """1단계(FLI·T/R) -> 2단계(단과중·Pn) -> 3단계(RTR) 3단 병목 진단."""
    # 착과 결정 시점(6~8주 전 평균) 우선 반영, 부족 시 최근 행 활용
    lo = max(0, target_idx - 8)
    hi = max(1, target_idx - 5) if target_idx >= 6 else target_idx + 1
    lag_sub = df.iloc[lo:hi]
    cur = df.iloc[target_idx]

    has_lag = len(lag_sub) > 0
    fli_val = float(lag_sub["fli"].mean()) if has_lag else float(cur["fli"])
    tr_val = (
        float(lag_sub["tr_index"].mean())
        if has_lag
        else float(cur["tr_index"])
    )
    wt_val = float(cur["fruit_weight_g"])
    pn_val = (
        float(lag_sub["pn_daily"].mean())
        if has_lag
        else float(cur["pn_daily"])
    )
    rtr_val = float(lag_sub["rtr"].mean()) if has_lag else float(cur["rtr"])

    # 1단계: FLI (0.85~1.15) 및 T/R율 (1.00~2.20)
    s1_fli_bad = (fli_val > 1.15) or (fli_val < 0.85)
    s1_tr_bad = (tr_val >= 2.20) or (tr_val < 1.00)
    stage1_bottleneck = s1_fli_bad or s1_tr_bad

    # 2단계: 단과중 (±12% 이탈) 및 Pn (기준 대비 -15% 미만)
    wt_dev = (wt_val - cfg.target_fruit_weight_g) / cfg.target_fruit_weight_g
    pn_dev = (pn_val - cfg.target_pn_daily) / cfg.target_pn_daily
    stage2_bottleneck = (abs(wt_dev) > 0.12) or (pn_dev < -0.15)

    # 3단계: RTR (1.90 ~ 2.40 이탈)
    stage3_bottleneck = (rtr_val > 2.40) or (rtr_val < 1.90)

    if stage1_bottleneck:
        primary = "1단계 병목 (FLI · T/R율 수분·착과 불균형)"
    elif stage2_bottleneck:
        primary = "2단계 병목 (단과중 · 순광합성량 Pn 동화 불균형)"
    elif stage3_bottleneck:
        primary = "3단계 병목 (RTR 광온도비 이탈)"
    else:
        primary = "병목 없음 (1~3단계 정상 균형)"

    return {
        "primary_bottleneck": primary,
        "stages": [
            {
                "step": "1단계 (FLI · T/R율)",
                "status": "병목" if stage1_bottleneck else "정상",
                "detail": f"FLI {fli_val:.2f} (적정 0.85~1.15) · T/R {tr_val:.2f}",
            },
            {
                "step": "2단계 (단과중 · Pn)",
                "status": "병목" if stage2_bottleneck else "정상",
                "detail": (
                    f"단과중 {wt_val:.1f}g (편차 {wt_dev * 100:+.1f}%) · "
                    f"Pn {pn_val:.2f}"
                ),
            },
            {
                "step": "3단계 (RTR)",
                "status": "병목" if stage3_bottleneck else "정상",
                "detail": f"RTR {rtr_val:.2f} (적정 1.90~2.40)",
            },
        ],
    }


def _safe_pearson(x: pd.Series, y: pd.Series) -> float:
    aligned = pd.concat([x, y], axis=1).dropna()
    if len(aligned) < 4:
        return 0.0
    xs = aligned.iloc[:, 0].to_numpy(dtype=float)
    ys = aligned.iloc[:, 1].to_numpy(dtype=float)
    if np.std(xs) < 1e-9 or np.std(ys) < 1e-9:
        return 0.0
    corr = float(np.corrcoef(xs, ys)[0, 1])
    return 0.0 if math.isnan(corr) else round(corr, 4)


def compute_pearson_correlations(
    df: pd.DataFrame,
    lag_weeks: int = 7,
) -> List[Dict[str, Any]]:
    """스윙 지수(%) 대상 당주 및 시차(6~8주) 피어슨 상관분석."""
    features = [
        ("dli_avg", "누적광량 (DLI)"),
        ("t24_avg", "적산온도 (T24)"),
        ("fruit_load", "과일 부하량"),
        ("pn_daily", "순광합성량 (Pn)"),
        ("tr_index", "T/R율"),
        ("fli", "착과부하 지수 (FLI)"),
        ("fruit_weight_g", "평균 단과중"),
        ("rtr", "광온도비 (RTR)"),
    ]
    rows: List[Dict[str, Any]] = []
    target = df["swing_index_pct"]
    for col, label in features:
        r_sync = _safe_pearson(target, df[col])
        r_lag = _safe_pearson(target, df[col].shift(lag_weeks))
        dominant = r_lag if abs(r_lag) >= abs(r_sync) else r_sync
        rows.append(
            {
                "variable": col,
                "label": label,
                "r_concurrent": r_sync,
                f"r_lag_{lag_weeks}w": r_lag,
                "abs_max_r": round(abs(dominant), 4),
            }
        )
    rows.sort(key=lambda item: item["abs_max_r"], reverse=True)
    return rows


def forecast_short_term_and_season(
    df: pd.DataFrame,
    cfg: SwingAnalysisConfig,
    bottleneck: Dict[str, Any],
) -> Dict[str, Any]:
    """4.8.2 향후 2~3주 단기 스윙 위험 예측 및 잔여 시즌(52주) 전망."""
    last_week = int(df["week"].iloc[-1])
    recent_ma = float(df["ma_3w"].iloc[-1])
    base_yield = recent_ma if recent_ma > 0 else cfg.target_weekly_yield

    # 향후 1~3주 예측은 6~8주 전 착과·광량·Pn 선행 지표 기반 산출
    short_term: List[Dict[str, Any]] = []
    for k in (1, 2, 3):
        lead_lag = 8 - k  # week+1 -> t-7, week+2 -> t-6, week+3 -> t-5
        ref_idx = max(0, len(df) - 1 - lead_lag)
        ref = df.iloc[ref_idx]

        signal = (
            0.55 * (float(ref["fli"]) - 1.0)
            + 0.30 * (float(ref["pn_daily"]) - 1.0)
            + 0.15 * ((float(ref["dli_avg"]) - 18.5) / 18.5)
        )
        pred_yield = round(max(0.50, base_yield * (1.0 + signal)), 3)
        pred_swing = round(((pred_yield - base_yield) / base_yield) * 100.0, 2)

        if abs(pred_swing) >= cfg.swing_threshold_pct:
            risk = "위험 (±20% 초과)"
        elif abs(pred_swing) >= 12.0:
            risk = "주의 (±12~20%)"
        else:
            risk = "안정 (±12% 미만)"

        direction = (
            "급등 피크 우려"
            if pred_swing > 12.0
            else ("급락 우려" if pred_swing < -12.0 else "균형 범위")
        )
        short_term.append(
            {
                "forecast_week": last_week + k,
                "source_lag_week": int(ref["week"]),
                "predicted_yield_kg_m2": pred_yield,
                "predicted_swing_pct": pred_swing,
                "risk_level": risk,
                "direction": direction,
            }
        )

    # 52주 잔여 시즌 전망
    ytd_yield = float(df["yield_kg_m2"].sum())
    season_rows: List[Dict[str, Any]] = []
    for w in range(1, last_week + 1):
        row = df.iloc[w - 1] if w <= len(df) else None
        val = float(row["yield_kg_m2"]) if row is not None else cfg.target_weekly_yield
        season_rows.append(
            {"week": w, "yield_kg_m2": round(val, 3), "type": "실측"}
        )

    remaining_sum = 0.0
    prev_val = float(df["yield_kg_m2"].iloc[-1])
    for w in range(last_week + 1, cfg.season_total_weeks + 1):
        offset = w - last_week
        if offset <= 3:
            w_val = short_term[offset - 1]["predicted_yield_kg_m2"]
        else:
            # 스윙 완충 조향 적용 시 목표 수확량으로 점진 감쇠 수렴
            season_curve = 1.0 - 0.12 * max(0, (w - 38) / 14.0)
            target_w = cfg.target_weekly_yield * season_curve
            w_val = round(prev_val + (target_w - prev_val) * 0.35, 3)
        prev_val = w_val
        remaining_sum += w_val
        season_rows.append(
            {"week": w, "yield_kg_m2": w_val, "type": "전망"}
        )

    total_projected = round(ytd_yield + remaining_sum, 2)
    target_season_total = round(
        cfg.target_weekly_yield * cfg.season_total_weeks, 2
    )
    attainment_pct = round(
        (total_projected / max(target_season_total, 1e-6)) * 100.0, 1
    )

    # 스윙 완충 조향 안내 생성
    max_abs_pred = max(abs(item["predicted_swing_pct"]) for item in short_term)
    avg_pred = sum(item["predicted_swing_pct"] for item in short_term) / 3.0
    if max_abs_pred >= cfg.swing_threshold_pct and avg_pred > 0:
        guidance = (
            "향후 2~3주 수확 급등(+20% 초과) 및 후속 착과 공백 위험: "
            "초기 화방 적과(과실부하 분산)와 함께 야간 온도 소폭 상향·"
            "급액 EC 완화로 동화산물 연속 분배를 유도하세요."
        )
    elif max_abs_pred >= cfg.swing_threshold_pct and avg_pred < 0:
        guidance = (
            "향후 2~3주 수확 급락(-20% 미만) 위험: "
            "선행 착과 저하 구간 보상을 위해 1단계 VEG 완충 조향"
            "(VWC +3~5%, 야간 보온, RTR 하향)으로 착과 회복을 우선하세요."
        )
    else:
        guidance = (
            f"단기 스윙 예측 최대 {max_abs_pred:.1f}%로 안정 범위입니다. "
            f"현재 진단({bottleneck['primary_bottleneck']})을 점검하며 "
            "표준 9S-9P 레시피를 유지하세요."
        )

    return {
        "short_term": short_term,
        "season_series": season_rows,
        "ytd_yield_kg_m2": round(ytd_yield, 2),
        "remaining_yield_kg_m2": round(remaining_sum, 2),
        "projected_total_kg_m2": total_projected,
        "target_season_kg_m2": target_season_total,
        "attainment_pct": attainment_pct,
        "buffering_guidance": guidance,
    }


def evaluate_swing_dashboard(
    df: pd.DataFrame,
    cfg: SwingAnalysisConfig | None = None,
    lag_weeks: int = 7,
) -> Dict[str, Any]:
    """4.8.1 + 4.8.2 통합 분석 실행."""
    active_cfg = cfg or SwingAnalysisConfig()
    clean_df = normalize_weekly_dataframe(df)
    swing_df = compute_swing_series(clean_df, active_cfg)
    target_idx = len(swing_df) - 1

    lag_windows = compute_lag_window_comparison(swing_df, target_idx)
    bottleneck = diagnose_three_stage_bottleneck(
        swing_df, target_idx, active_cfg
    )
    correlations = compute_pearson_correlations(swing_df, lag_weeks=lag_weeks)
    forecast = forecast_short_term_and_season(
        swing_df, active_cfg, bottleneck
    )

    latest = swing_df.iloc[-1]
    return {
        "swing_df": swing_df,
        "latest_week": int(latest["week"]),
        "latest_yield": float(latest["yield_kg_m2"]),
        "latest_ma3w": round(float(latest["ma_3w"]), 3),
        "latest_swing_pct": float(latest["swing_index_pct"]),
        "latest_status": str(latest["swing_status"]),
        "lag_windows": lag_windows,
        "bottleneck": bottleneck,
        "correlations": correlations,
        "forecast": forecast,
    }
