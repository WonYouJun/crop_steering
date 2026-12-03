from dataclasses import dataclass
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
    }


if __name__ == "__main__":
    import json

    sample = SteeringInput(
        stem_diameter=13.8,
        st_stem_diameter=11.0,
        transpiration_daily=4.8,
        st_transpiration_daily=3.6,
        night_dryback_pct=6.0,
        truss_dist_cm=21.5,
        leaf_posture_code="UP",
        leaf_spad=49.0,
        cum_pn_daily=1.2,
        n_supply_daily=1.1,
        current_stage="STANDBY",
    )
    result = evaluate_crop_steering(sample)
    print(json.dumps(result, indent=2, ensure_ascii=False))
