"""
sRPE Load Predictor.

Priority:
  1. Per-athlete personal Ridge model (if trained) — highest accuracy.
  2. Deterministic formula fallback (Foster sRPE + HR intensity + elevation).
"""
from __future__ import annotations

import numpy as np

from app.schemas import (
    ConfidenceInterval,
    PredictLoadRequest,
    PredictLoadResponse,
)
from app.services.srpe_research import build_personal_features

MODEL_VERSION = "2.0.0"

_LOAD_CATEGORIES = [
    (50, "very_low"),
    (150, "low"),
    (350, "moderate"),
    (600, "high"),
    (float("inf"), "very_high"),
]


def _categorise(load: float) -> str:
    for threshold, label in _LOAD_CATEGORIES:
        if load <= threshold:
            return label
    return "very_high"


def _formula_fallback(req: PredictLoadRequest) -> tuple[float, float]:
    foster = req.rpe * req.duration_minutes

    time85 = req.time_above_85pct_hrmax_minutes or 0.0
    intensity_factor = 1.0 + (time85 / req.duration_minutes if req.duration_minutes > 0 else 0.0)

    elev_bonus = 1.0
    if req.elevation_gain_meters and req.duration_minutes > 0:
        elev_rate = req.elevation_gain_meters / (req.duration_minutes / 60.0)
        elev_bonus = 1.0 + min(elev_rate / 1000.0, 0.25)

    pace_penalty = 1.0 + (req.pace_variability_coef or 0.0) * 0.15

    # ACWR overtraining penalty: loads during high ACWR are actually harder
    acwr = req.acwr or 1.0
    acwr_factor = 1.0 + max(0.0, (acwr - 1.3) * 0.1)

    adj = intensity_factor * elev_bonus * pace_penalty * acwr_factor
    return foster * adj, adj


class LoadPredictor:
    def __init__(self) -> None:
        self._version = MODEL_VERSION

    def load(self) -> None:
        pass  

    @property
    def version(self) -> str:
        return self._version

    def predict(
        self,
        req: PredictLoadRequest,
        srpe_service: "SrpeResearchService | None" = None,
    ) -> PredictLoadResponse:
        foster_srpe = req.rpe * req.duration_minutes

        # Tracker sRPE (HR-derived, if data available)
        tracker_srpe: float | None = None
        if req.avg_heart_rate and req.max_heart_rate and req.resting_heart_rate:
            hr_range = req.max_heart_rate - req.resting_heart_rate
            if hr_range > 0:
                rpe_est = 10.0 * (req.avg_heart_rate - req.resting_heart_rate) / hr_range
                rpe_est = max(1.0, min(10.0, rpe_est))
                time85 = req.time_above_85pct_hrmax_minutes or 0.0
                if_val = 1.0 + time85 / req.duration_minutes if req.duration_minutes > 0 else 1.0
                tracker_srpe = round(rpe_est * req.duration_minutes * if_val, 1)

        # ── Priority: personal model → formula fallback 
        personal_used = False
        if srpe_service is not None and req.user_id and srpe_service.has_model(req.user_id):
            X_personal = build_personal_features(req, tracker_srpe)
            personal_pred = srpe_service.predict(req.user_id, X_personal)
            if personal_pred is not None:
                refined = personal_pred
                if refined <= 10.0:
                    refined = refined * req.duration_minutes
                personal_used = True
                margin = refined * 0.12
                lower, upper = refined - margin, refined + margin

        if not personal_used:
            refined, _ = _formula_fallback(req)
            margin = refined * 0.20
            lower, upper = refined - margin, refined + margin

        adj_factor = refined / foster_srpe if foster_srpe > 0 else 1.0

        refined    = round(max(0.0, refined), 1)
        lower      = round(max(0.0, lower), 1)
        upper      = round(max(lower, upper), 1)
        adj_factor = round(adj_factor, 3)

        version = (f"{self._version}+personal" if personal_used else self._version)

        return PredictLoadResponse(
            user_id=req.user_id,
            session_id=req.session_id,
            refined_training_load=refined,
            confidence_interval=ConfidenceInterval(lower=lower, upper=upper),
            foster_srpe=round(foster_srpe, 1),
            tracker_srpe=tracker_srpe,
            ml_adjustment_factor=adj_factor,
            load_category=_categorise(refined),
            model_version=version,
        )
