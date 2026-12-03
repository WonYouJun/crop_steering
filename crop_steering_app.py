import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from crop_steering_engine import SteeringInput, evaluate_crop_steering
from swing_analysis_engine import (
    SwingAnalysisConfig,
    evaluate_swing_dashboard,
    generate_sample_weekly_data,
)


st.set_page_config(
    page_title="CropSteering 4.2 & 4.8",
    layout="wide",
)

st.title("작물 생육 조향(4.2) 및 수확량 스윙 분석·예측(4.8)")
st.caption(
    "4.2 GBI·5대 레버·C/N율 자율 조향과 "
    "4.8.1~4.8.2 수확량 스윙 통합 관제"
)


def render_steering_tab() -> None:
    st.subheader("4.2 작물 생육 조향 자율 판단 및 제어")
    col_in, col_out = st.columns([1, 1.5], gap="large")

    with col_in:
        st.markdown("##### 1) 4.2.1 진단 실측 입력")
        stem_d = st.slider(
            "줄기 직경 stem_diameter (mm)", 6.0, 16.0, 13.8, 0.1
        )
        st_stem = st.slider(
            "기준 줄기 st_stem_diameter (mm)", 7.0, 14.0, 11.0, 0.1
        )
        transp = st.slider(
            "일일 증산량 transpiration_daily", 0.5, 6.5, 4.8, 0.1
        )
        st_transp = st.slider(
            "기준 증산량 st_transpiration_daily", 0.5, 6.0, 3.6, 0.1
        )
        dryback = st.slider(
            "야간 드라이백 night_dryback_pct (%)", 1.0, 24.0, 6.0, 0.5
        )
        truss = st.slider(
            "화방 거리 truss_dist_cm (cm)", 10.0, 26.0, 21.5, 0.5
        )
        posture = st.selectbox(
            "상부 엽자세 leaf_posture_code", ["UP", "FLAT", "CURL"]
        )
        spad = st.slider("엽색 SPAD leaf_spad", 28.0, 58.0, 49.0, 0.5)

        st.markdown("##### 2) 4.2.3 C/N율 및 가드레일 입력")
        cum_pn = st.slider("광합성 적산 cum_pn_daily", 0.4, 1.8, 1.2, 0.02)
        n_sup = st.slider("질소 유입 지수 n_supply_daily", 0.4, 1.8, 1.1, 0.02)
        cwsi = st.slider("수분 스트레스 cwsi", 0.05, 0.95, 0.25, 0.01)
        tr_idx = st.slider("T/R 지수 tr_index", 0.8, 3.4, 1.5, 0.05)
        cur_stg = st.selectbox(
            "이전 조향 단계 current_stage",
            ["STANDBY", "GEN_1", "GEN_2", "VEG_1", "VEG_2"],
        )

    inp = SteeringInput(
        stem_diameter=stem_d,
        st_stem_diameter=st_stem,
        transpiration_daily=transp,
        st_transpiration_daily=st_transp,
        night_dryback_pct=dryback,
        truss_dist_cm=truss,
        leaf_posture_code=posture,
        leaf_spad=spad,
        cum_pn_daily=cum_pn,
        n_supply_daily=n_sup,
        cwsi=cwsi,
        tr_index=tr_idx,
        current_stage=cur_stg,
    )
    res = evaluate_crop_steering(inp)

    with col_out:
        m1, m2, m3, m4 = st.columns(4)
        m1.metric("gbi_score", f"{res['gbi_score']:+.4f}", "기준 0.00")
        m2.metric("cn_ratio", f"{res['cn_ratio']:.4f}", "정상 0.90~1.10")
        m3.metric(
            "steering_stage",
            res["steering_stage"],
            f"active={res['steering_active']}",
        )
        guard_txt = "발동" if (cwsi >= 0.60 or tr_idx >= 2.50) else "정상"
        m4.metric("가드레일", guard_txt, f"CWSI {cwsi:.2f}")

        st.info(f"판단 사유: {res['reason']}")

        st.markdown("##### 4.2.1 지표별 편차 점수 및 가중치")
        sc = res["scores"]
        score_rows = [
            ("줄기 직경 (D, 30%)", "gbi_stem_score", sc["gbi_stem_score"]),
            ("일일 증산량 (T, 25%)", "gbi_transp_score", sc["gbi_transp_score"]),
            ("야간 드라이백 (W, 25%)", "gbi_dryback_score", sc["gbi_dryback_score"]),
            (
                "화방·엽자세 (A, 10%)",
                "gbi_truss_leaf_score",
                sc["gbi_truss_leaf_score"],
            ),
            ("엽색 SPAD (C, 10%)", "gbi_spad_score", sc["gbi_spad_score"]),
        ]
        st.dataframe(
            pd.DataFrame(score_rows, columns=["항목", "변수코드", "점수"]),
            use_container_width=True,
            hide_index=True,
        )

        st.markdown("##### 4.2.2 5대 조향 레버 처방 목표 (st_*)")
        lv = res["levers"]
        temp_str = (
            f"{lv['st_t_day']} / {lv['st_t_night']} / "
            f"{lv['st_dif_temp']} °C"
        )
        scr_str = f"{lv['st_screen1_pct']}% / {lv['st_screen2_pct']}%"
        lever_rows = [
            ("주야간 온도 & DIF", "st_t_day/night/dif", temp_str),
            ("배지 함수율 (WC)", "st_vwc", f"{lv['st_vwc']} %"),
            (
                "야간 드라이백",
                "st_night_dryback_pct",
                f"{lv['st_night_dryback_pct']} %",
            ),
            ("급액 농도 (EC)", "st_feed_ec", f"{lv['st_feed_ec']} dS/m"),
            ("1차/2차 스크린", "st_screen1/2_pct", scr_str),
        ]
        st.dataframe(
            pd.DataFrame(lever_rows, columns=["조향 레버", "변수코드", "목표"]),
            use_container_width=True,
            hide_index=True,
        )
        st.caption(
            "주의: n_supply_daily(EC·관수 기반)와 cn_ratio는 조향 제어용 "
            "지수이며 실제 식물체 화학적 C/N율과 구분하여 해석합니다."
        )


def render_swing_tab(weekly_df: pd.DataFrame, lag_w: int) -> None:
    st.subheader("4.8.1 수확량 스윙 분석 · 시차 대조 · 3단 병목 진단")
    try:
        cfg = SwingAnalysisConfig()
        result = evaluate_swing_dashboard(
            weekly_df, cfg=cfg, lag_weeks=lag_w
        )
    except ValueError as err:
        st.error(f"데이터 형식 오류: {err}")
        return

    sdf = result["swing_df"]
    primary_bn = result["bottleneck"]["primary_bottleneck"]

    k1, k2, k3, k4 = st.columns(4)
    k1.metric(
        "최근 주차",
        f"W{result['latest_week']}",
        f"수확 {result['latest_yield']} kg/m2",
    )
    k2.metric("3주 이동평균", f"{result['latest_ma3w']} kg/m2")
    k3.metric(
        "스윙 지수",
        f"{result['latest_swing_pct']:+.2f} %",
        result["latest_status"],
    )
    k4.metric("최우선 병목", primary_bn.split("(")[0].strip())

    fig = go.Figure()
    fig.add_trace(
        go.Bar(
            x=sdf["week"],
            y=sdf["swing_index_pct"],
            name="스윙 지수(%)",
        )
    )
    fig.add_hline(y=20.0, line_dash="dash", line_color="red")
    fig.add_hline(y=-20.0, line_dash="dash", line_color="blue")
    fig.update_layout(
        height=300,
        margin=dict(l=20, r=20, t=30, b=20),
        xaxis_title="주차 (Week)",
        yaxis_title="Swing Index (%)",
    )
    st.plotly_chart(fig, use_container_width=True)

    c_left, c_right = st.columns(2, gap="large")
    with c_left:
        st.markdown("##### 1~4주 / 5~7주 / 8주 시차 구간 환경·부하 대조")
        st.dataframe(
            pd.DataFrame(result["lag_windows"]),
            use_container_width=True,
            hide_index=True,
        )
        st.markdown("##### 3단 병목 진단 (FLI·T/R -> 단과중·Pn -> RTR)")
        st.dataframe(
            pd.DataFrame(result["bottleneck"]["stages"]),
            use_container_width=True,
            hide_index=True,
        )

    with c_right:
        st.markdown(
            f"##### 스윙 지수 대상 피어슨 상관분석 (시차 {lag_w}주 포함)"
        )
        st.dataframe(
            pd.DataFrame(result["correlations"]),
            use_container_width=True,
            hide_index=True,
        )


def render_forecast_tab(weekly_df: pd.DataFrame, lag_w: int) -> None:
    st.subheader("4.8.2 단기 스윙 위험 예측 및 잔여 시즌(52주) 전망")
    try:
        result = evaluate_swing_dashboard(weekly_df, lag_weeks=lag_w)
    except ValueError as err:
        st.error(f"데이터 형식 오류: {err}")
        return

    fc = result["forecast"]
    m1, m2, m3, m4 = st.columns(4)
    m1.metric("누적 기수확량", f"{fc['ytd_yield_kg_m2']} kg/m2")
    m2.metric("잔여 예상량 (~52주)", f"{fc['remaining_yield_kg_m2']} kg/m2")
    m3.metric("52주 총 전망", f"{fc['projected_total_kg_m2']} kg/m2")
    m4.metric(
        "목표 달성률",
        f"{fc['attainment_pct']} %",
        f"목표 {fc['target_season_kg_m2']}",
    )

    st.warning(f"스윙 완충 조향 안내: {fc['buffering_guidance']}")

    st.markdown("##### 향후 2~3주 단기 스윙 위험 예측")
    st.dataframe(
        pd.DataFrame(fc["short_term"]),
        use_container_width=True,
        hide_index=True,
    )

    season_df = pd.DataFrame(fc["season_series"])
    fig_s = go.Figure()
    for typ, grp in season_df.groupby("type"):
        fig_s.add_trace(
            go.Scatter(
                x=grp["week"],
                y=grp["yield_kg_m2"],
                mode="lines+markers",
                name=typ,
            )
        )
    fig_s.update_layout(
        height=320,
        margin=dict(l=20, r=20, t=30, b=20),
        xaxis_title="주차 (Week 1 ~ 52)",
        yaxis_title="주간 수확량 (kg/m2)",
    )
    st.plotly_chart(fig_s, use_container_width=True)


with st.sidebar:
    st.header("데이터 및 분석 설정")
    uploaded = st.file_uploader("주간 생육·환경 CSV 업로드", type=["csv"])
    lag_weeks = st.slider("피어슨 상관 시차 (주)", 6, 8, 7, 1)
    if uploaded is not None:
        raw_df = pd.read_csv(uploaded)
    else:
        raw_df = generate_sample_weekly_data(32)
        st.info("기본 내장 32주 샘플 데이터를 사용 중입니다.")
    sample_csv = (
        generate_sample_weekly_data(32)
        .to_csv(index=False)
        .encode("utf-8")
    )
    st.download_button(
        "샘플 CSV 내려받기",
        data=sample_csv,
        file_name="sample_weekly_swing_data.csv",
        mime="text/csv",
    )

tab1, tab2, tab3 = st.tabs(
    [
        "4.2 생육 조향",
        "4.8.1 수확량 스윙 분석",
        "4.8.2 스윙 예측 · 52주 전망",
    ]
)

with tab1:
    render_steering_tab()
with tab2:
    render_swing_tab(raw_df, lag_weeks)
with tab3:
    render_forecast_tab(raw_df, lag_weeks)
