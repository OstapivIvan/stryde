"""
Readiness & Fatigue Assessment.

Deterministic TSB-zone heuristic with optional ML correction (5% weight).

Outputs:
  - readiness_score  0–100  (high = ready to train hard)
  - fatigue_level    0–100  (high = tired / over-reached)
  - injury_risk      0–100  (high = monotony / ramp rate danger)
"""
from __future__ import annotations
import os
from pathlib import Path

import joblib
import numpy as np

from app.schemas import (
    PredictReadinessRequest,
    PredictReadinessResponse,
)
from app.services.feature_engineering import readiness_features

MODEL_PATH        = Path(os.getenv("MODEL_DIR", "/app/models")) / "readiness_model.joblib"
MODEL_PATH_PMDATA = Path(os.getenv("MODEL_DIR", "/app/models")) / "readiness_model_pmdata.joblib"
MODEL_VERSION = "2.1.0"

_READINESS_LABELS = [
    (25, "very_low"),
    (45, "low"),
    (65, "moderate"),
    (80, "high"),
    (float("inf"), "optimal"),
]

_FATIGUE_LABELS = [
    (20, "fresh"),
    (40, "mild"),
    (60, "moderate"),
    (80, "high"),
    (float("inf"), "severe"),
]


def _label(value: float, thresholds) -> str:
    for thresh, label in thresholds:
        if value <= thresh:
            return label
    return thresholds[-1][1]


def _acwr_injury_modifier(acwr: float) -> float:
    """
    Additional injury risk from ACWR (Gabbett 2016 evidence):
      0.8–1.3  → safe zone, no extra risk
      1.3–1.5  → moderate warning (+0 to +20 pts)
      >1.5     → danger zone (up to +50 pts)
    """
    if acwr <= 1.3:
        return 0.0
    if acwr <= 1.5:
        return (acwr - 1.3) / 0.2 * 20.0
    return 20.0 + min((acwr - 1.5) * 100.0, 30.0)


def _tsb_heuristic(req: PredictReadinessRequest) -> tuple[float, float, float]:
    tsb = req.tsb_tracker if req.tsb_tracker is not None else req.tsb
    atl = req.atl_7d_tracker if req.atl_7d_tracker is not None else req.atl_7d
    ctl = req.ctl_28d_tracker if req.ctl_28d_tracker is not None else req.ctl_28d
    acwr = req.acwr if req.acwr is not None else (atl / (ctl + 1e-6))
    acwr = min(acwr, 3.0)

    # Detraining path: athlete has been inactive long enough that TSB is meaningless.
    # CTL is decaying but still nonzero — model would otherwise see "fresh athlete" and
    # produce normal/high readiness, or confuse 0 ATL + high CTL with overtraining.
    days_off = req.days_since_last_session
    if days_off >= 14:
        # After 2+ weeks off, fitness is partially retained but readiness needs a
        # gradual return-to-training signal, not a "you're fresh, go hard" signal.
        decay = min(1.0, (days_off - 14) / 28.0)   # 0 at 14d, 1.0 at 42d
        readiness = max(30.0, 65.0 - decay * 20.0)
        fatigue = max(5.0, 15.0 - decay * 10.0)    # detraining ≠ fatigue
        injury_risk = min(50.0, 20.0 + decay * 30.0)  # deconditioning raises injury risk on return
        return readiness, fatigue, injury_risk

    # Readiness: peaks in the performance zone (TSB +5 to +50).
    # Detraining only becomes relevant above TSB +50 (extreme taper / long break).
    # Thresholds calibrated to sRPE load units (CTL ~200–400 range).
    readiness = 50.0
    if tsb > 50:
        readiness = 90.0 - (tsb - 50) * 0.5   # mild detraining penalty above extreme taper
    elif tsb >= 10:
        readiness = 78.0 + (tsb - 10) * 0.3   # performance zone
    elif tsb >= 0:
        readiness = 70.0 + tsb * 0.8
    elif tsb >= -15:
        readiness = 60.0 + (tsb + 15) * 0.67
    elif tsb >= -30:
        readiness = 30.0 + (tsb + 30) * 2.0
    else:
        readiness = max(10.0, 30.0 + (tsb + 30) * 0.5)

    # ACWR readiness penalty — high ACWR means athlete is likely carrying fatigue
    if acwr > 1.5:
        readiness *= max(0.5, 1.0 - (acwr - 1.5) * 0.3)

    # Rest day bonus
    if req.had_rest_day_yesterday:
        readiness = min(100.0, readiness * 1.08)
    if req.days_since_last_session >= 2:
        readiness = min(100.0, readiness * 1.05)

    readiness = max(5.0, min(100.0, readiness))

    # Fatigue: inversely related to TSB, amplified by high ATL ramp
    fatigue = 50.0 - tsb * 0.8
    fatigue += max(0.0, (atl - ctl) * 0.3)  # ramp penalty
    if req.sessions_last_3d >= 3:
        fatigue += 10.0  # back-to-back sessions
    if acwr > 1.3:
        fatigue += (acwr - 1.3) * 20.0  # ACWR fatigue contribution
    fatigue = max(0.0, min(100.0, fatigue))

    # Injury risk: ramp rate + monotony + ACWR danger zone
    ramp_rate = abs(atl - ctl) / (ctl + 1.0)
    monotony = req.sessions_last_3d / req.sessions_last_7d if req.sessions_last_7d > 0 else 0.0
    injury_risk = ramp_rate * 100.0 * 0.5 + monotony * 35.0
    if atl > ctl * 1.3:
        injury_risk += 15.0
    injury_risk += _acwr_injury_modifier(acwr)
    injury_risk = min(100.0, injury_risk)

    return readiness, fatigue, injury_risk


def _recovery_message(
    readiness: float,
    fatigue: float,
    tsb: float,
    days_rest: int,
    acwr: float,
    injury_risk: float,
) -> str:
    # Long inactivity — return-to-training guidance takes priority over all other signals
    if days_rest >= 14:
        weeks = days_rest // 7
        return (
            f"You haven't trained in {weeks} week{'s' if weeks != 1 else ''}. "
            "Start with an easy session at RPE 4–5 and build back gradually over the next 1–2 weeks "
            "to reduce injury risk from deconditioning."
        )

    # ACWR danger zone takes priority
    if acwr > 1.5:
        return (
            f"ACWR is {acwr:.2f} — well above the safe zone (0.8–1.3). "
            "Reduce training load this week to lower injury risk."
        )
    if injury_risk >= 70:
        return (
            "Injury risk is elevated due to a training spike or repetitive loading. "
            "Take a rest day or reduce intensity significantly."
        )
    if readiness >= 75 and fatigue <= 35:
        return "You are well-recovered and ready for a quality training session."
    if readiness >= 55 and fatigue <= 55:
        return "You have adequate readiness. Moderate effort is recommended."
    if fatigue >= 70:
        return "Significant fatigue detected. Prioritise rest or a very easy recovery session."
    if tsb < -30:
        return (
            "Training Stress Balance is critically low. "
            "Take a rest day or reduce intensity significantly."
        )
    if acwr > 1.3:
        return (
            f"ACWR is {acwr:.2f} — approaching the caution zone. "
            "Keep today's session easy to avoid a rapid load spike."
        )
    if days_rest == 0:
        return "Consider a rest day — consecutive training without recovery increases injury risk."
    return "Moderate fatigue present. Keep today's session easy and focus on sleep and nutrition."


class ReadinessAssessor:
    def __init__(self) -> None:
        self._model       = None   # SoccerMon model
        self._model_pmdata = None  # PMData model
        self._version = MODEL_VERSION

    def load(self) -> None:
        if MODEL_PATH.exists():
            self._model = joblib.load(MODEL_PATH)
        if MODEL_PATH_PMDATA.exists():
            self._model_pmdata = joblib.load(MODEL_PATH_PMDATA)

    @property
    def version(self) -> str:
        return self._version

    def assess(self, req: PredictReadinessRequest) -> PredictReadinessResponse:
        # Prefer tracker metrics for ACWR when available
        effective_atl = req.atl_7d_tracker if req.atl_7d_tracker is not None else req.atl_7d
        effective_ctl = req.ctl_28d_tracker if req.ctl_28d_tracker is not None else req.ctl_28d
        acwr = req.acwr if req.acwr is not None else (effective_atl / (effective_ctl + 1e-6))
        acwr = float(min(acwr, 3.0))
       
        h_readiness, h_fatigue, h_injury = _tsb_heuristic(req)

        ml_preds: list[np.ndarray] = []
        X = readiness_features(req)

        if self._model is not None:
            ml_preds.append(self._model.predict(X)[0])
        if self._model_pmdata is not None:
            try:
                ml_preds.append(self._model_pmdata.predict(X)[0])
            except Exception:
                pass  # feature mismatch safety net

        if ml_preds:
            avg_ml = np.mean(ml_preds, axis=0)
            ml_readiness = float(np.clip(avg_ml[0], 0, 100))
            ml_fatigue   = float(np.clip(avg_ml[1], 0, 100))

            readiness   = 0.95 * h_readiness + 0.05 * ml_readiness
            fatigue     = 0.95 * h_fatigue   + 0.05 * ml_fatigue
            injury_risk = h_injury  # 100% heuristic: ML learns trivial f(acwr)

            n_models   = len(ml_preds)
            # confidence: 0.74 with 1 model, 0.76 with both models
            confidence = round(0.72 + n_models * 0.02, 2)
        else:
            readiness, fatigue, injury_risk = h_readiness, h_fatigue, h_injury
            confidence = 0.65

        readiness = round(readiness, 1)
        fatigue = round(fatigue, 1)
        injury_risk = round(injury_risk, 1)

        return PredictReadinessResponse(
            user_id=req.user_id,
            readiness_score=readiness,
            fatigue_level=fatigue,
            injury_risk_proxy=injury_risk,
            readiness_label=_label(readiness, _READINESS_LABELS),
            fatigue_label=_label(fatigue, _FATIGUE_LABELS),
            recovery_recommendation=_recovery_message(
                readiness, fatigue, req.tsb, req.days_since_last_session,
                acwr, injury_risk,
            ),
            confidence=round(confidence, 2),
            model_version=self._version,
        )
