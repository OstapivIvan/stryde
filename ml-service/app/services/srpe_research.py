from __future__ import annotations

import os
from pathlib import Path

import numpy as np

from app.schemas import (
    FeatureImportanceItem,
    ModelCvScore,
    SrpeFeatureImportanceResponse,
    SrpeTrainingSample,
    TrainSrpeModelRequest,
    TrainSrpeModelResponse,
)

_MODEL_DIR = Path(os.getenv("MODEL_DIR", "/app/models"))

FEATURE_NAMES = [
    "duration_minutes",
    "avg_heart_rate",
    "time_above_85pct_hrmax_minutes",
    "hr_reserve_ratio",
    "distance_meters",
    "tracker_srpe_normalised",
    "edwards_trimp_normalised",
    "lucy_trimp_normalised",
    "workout_type",
]

MODEL_VERSION = "srpe-research-1.4.0"


def _build_X_y(samples: list[SrpeTrainingSample]) -> tuple[np.ndarray, np.ndarray]:
    rows = []
    y = []

    for s in samples:
        dur = s.duration_minutes
        row = [
            dur,
            s.avg_heart_rate or 0.0,
            s.time_above_85pct_hrmax_minutes or 0.0,
            s.hr_reserve_ratio or 0.0,
            (s.distance_meters or 0.0) / 1000.0,   # km
            (s.tracker_srpe or 0.0) / dur if dur > 0 else 0.0,
            (s.edwards_trimp or 0.0) / dur if dur > 0 else 0.0,
            (s.lucy_trimp or 0.0) / dur if dur > 0 else 0.0,
            float(s.workout_type),
        ]
        rows.append(row)
        y.append(s.athlete_reported_rpe)

    return np.array(rows, dtype=np.float32), np.array(y, dtype=np.float32)


def _cv_score(model, X: np.ndarray, y: np.ndarray, n_folds: int = 5) -> ModelCvScore:
    from sklearn.model_selection import KFold
    from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

    kf = KFold(n_splits=n_folds, shuffle=True, random_state=42)
    maes, rmses, r2s = [], [], []

    for train_idx, val_idx in kf.split(X):
        X_train, X_val = X[train_idx], X[val_idx]
        y_train, y_val = y[train_idx], y[val_idx]
        model.fit(X_train, y_train)
        preds = model.predict(X_val)
        maes.append(mean_absolute_error(y_val, preds))
        rmses.append(np.sqrt(mean_squared_error(y_val, preds)))
        r2s.append(r2_score(y_val, preds))

    return ModelCvScore(
        mae_mean=round(float(np.mean(maes)), 3),
        mae_std=round(float(np.std(maes)), 3),
        rmse_mean=round(float(np.mean(rmses)), 3),
        rmse_std=round(float(np.std(rmses)), 3),
        r2_mean=round(float(np.mean(r2s)), 3),
        r2_std=round(float(np.std(r2s)), 3),
        n_folds=n_folds,
    )


def _feature_importances(model) -> list[FeatureImportanceItem]:
    """Extract feature importances — works for RF, XGBoost, and Linear (abs coef)."""
    if hasattr(model, "feature_importances_"):
        imps = model.feature_importances_
    elif hasattr(model, "coef_"):
        imps = np.abs(model.coef_)
    else:
        return []

    total = imps.sum()
    normed = (imps / total) if total > 0 else imps
    ranked = sorted(
        zip(FEATURE_NAMES, normed.tolist()),
        key=lambda x: x[1],
        reverse=True,
    )
    return [
        FeatureImportanceItem(feature=name, importance=round(imp, 4), rank=i + 1)
        for i, (name, imp) in enumerate(ranked)
    ]


def _approx_trimps(
    avg_hr: float,
    max_hr: float,
    resting_hr: float,
    duration: float,
    time_above_85: float,
) -> tuple[float, float, float]:
    """Approximate Edwards TRIMP, Lucy TRIMP, and relative effort from HR summary stats.

    These are only approximations — the exact values require per-second HR data.
    The goal is to keep the LinearRegression model in-distribution at inference
    (they were non-zero during training) rather than achieve perfect accuracy.

    Returns (edwards_trimp, lucy_trimp, relative_effort).
    """
    hr_range = max_hr - resting_hr
    if hr_range <= 0 or duration <= 0:
        return 0.0, 0.0, 0.0

    avg_hr_pct_max = avg_hr / max_hr if max_hr > 0 else 0.5

    # ── Edwards TRIMP (5 zones: 50-60, 60-70, 70-80, 80-90, 90-100 % HRmax) ──
    # Approximate time distribution: assume a Gaussian-like spread centred on avg HR.
    # Simplify to a triangle: most time near avg_hr, tail at t85.
    t_z5 = time_above_85                          # >85 %HRmax (zone 4-5)
    t_low = duration - t_z5                       # <85 %HRmax (zone 1-3)

    # Zone multipliers weighted by fraction of t_low in each zone
    if avg_hr_pct_max < 0.60:
        z_mult_low = 1.0
    elif avg_hr_pct_max < 0.70:
        z_mult_low = 1.5
    elif avg_hr_pct_max < 0.80:
        z_mult_low = 2.5
    else:
        z_mult_low = 3.5

    z_mult_high = 4.5  # Zone 4-5 average
    edwards_trimp = t_low * z_mult_low + t_z5 * z_mult_high

    # ── Lucy TRIMP (3 zones: <75%, 75-85%, >85% HRmax) 
    # Zone 3 = t_z5 (already have it); split remaining time into zones 1 and 2.
    threshold_75 = 0.75 * max_hr
    if avg_hr <= threshold_75:
        t_z2 = 0.0
        t_z1 = t_low
    elif avg_hr <= 0.85 * max_hr:
        # avg HR is in zone 2 → roughly half in each side
        ratio = (avg_hr - threshold_75) / (0.85 * max_hr - threshold_75)
        t_z2 = t_low * ratio
        t_z1 = t_low - t_z2
    else:
        t_z2 = t_low * 0.5
        t_z1 = t_low * 0.5

    lucy_trimp = t_z1 * 1.0 + t_z2 * 2.0 + t_z5 * 3.0

    # ── Relative effort (Strava-style: TRIMP-like HR-reserve weighted minutes) ─
    hrr = (avg_hr - resting_hr) / hr_range
    hrr = max(0.0, min(1.0, hrr))
    relative_effort = duration * hrr * (0.64 * 2.718 ** (1.92 * hrr))  # Banister

    return edwards_trimp, lucy_trimp, relative_effort


def build_personal_features(req: "PredictLoadRequest", tracker_srpe: "float | None" = None) -> "np.ndarray":
    """Build the 9-feature vector expected by the per-athlete sRPE model.

    Maps a PredictLoadRequest (inference time) to the same feature layout
    used by _build_X_y() during training. foster_srpe_normalised is excluded
    (it equals RPE = the training target, which would be circular).
    peak_heart_rate, pace_variability_cv and aerobic_decoupling_pct are excluded
    because they are unavailable for Fitbit users and always zero — constant
    features add no information and were removed in v1.2.0.
    relative_effort_normalised removed in v1.4.0: mathematically identical to
    lucy_trimp_normalised after /duration normalisation — zero information gain.
    """
    dur = req.duration_minutes

    avg_hr  = req.avg_heart_rate or 0.0
    max_hr  = req.max_heart_rate or 0.0
    rest_hr = req.resting_heart_rate or 0.0
    t85     = req.time_above_85pct_hrmax_minutes or 0.0

    # HR reserve ratio: (avg_hr - rest) / (max - rest)
    hr_reserve = 0.0
    if avg_hr and max_hr and rest_hr:
        hr_range = max_hr - rest_hr
        if hr_range > 0:
            hr_reserve = (avg_hr - rest_hr) / hr_range
            hr_reserve = max(0.0, min(1.0, hr_reserve))

    tracker_norm = (tracker_srpe / dur) if (tracker_srpe and dur > 0) else 0.0

    # Approximate TRIMP values from HR summary stats
    if avg_hr and max_hr:
        edwards, lucy, _ = _approx_trimps(avg_hr, max_hr, rest_hr, dur, t85)
    else:
        edwards = lucy = 0.0

    row = [
        dur,
        avg_hr,
        t85,
        hr_reserve,
        (req.distance_meters or 0.0) / 1000.0,
        tracker_norm,
        edwards / dur if dur > 0 else 0.0,
        lucy / dur if dur > 0 else 0.0,
        float(req.workout_type),
    ]
    assert len(row) == len(FEATURE_NAMES), \
        f"build_personal_features row length {len(row)} != {len(FEATURE_NAMES)}"
    return np.array([row], dtype=np.float32)


def _model_path(user_id: str) -> Path:
    """models/srpe_<user_id>.joblib  (dashes kept — no ambiguity with UUID format)"""
    return _MODEL_DIR / f"srpe_{user_id}.joblib"

def _meta_path(user_id: str) -> Path:
    return _MODEL_DIR / f"srpe_{user_id}_meta.joblib"


class SrpeResearchService:
    def __init__(self) -> None:
        self._models: dict[str, object] = {}
        self._metas:  dict[str, dict]   = {}

    def load(self) -> None:
        """Scan models/ at startup and load every existing per-athlete model."""
        import joblib
        import logging
        logger = logging.getLogger(__name__)

        for meta_file in _MODEL_DIR.glob("srpe_*_meta.joblib"):
            # filename: srpe_<uuid>_meta.joblib  → strip prefix + suffix
            stem    = meta_file.stem                    # srpe_<uuid>_meta
            user_id = stem[len("srpe_"):-len("_meta")]  # <uuid>
            model_file = _model_path(user_id)
            if not model_file.exists():
                continue
            try:
                self._models[user_id] = joblib.load(model_file)
                self._metas[user_id]  = joblib.load(meta_file)
            except Exception as exc:
                logger.warning("Failed to load sRPE model for %s: %s", user_id, exc)

        if self._models:
            logger.info(
                "Loaded per-athlete sRPE models for %d user(s): %s",
                len(self._models), list(self._models.keys()),
            )

    def train(self, request: TrainSrpeModelRequest) -> TrainSrpeModelResponse:
        import joblib
        from sklearn.linear_model import Ridge
        from sklearn.preprocessing import StandardScaler
        from sklearn.pipeline import Pipeline

        X, y = _build_X_y(request.samples)

        n_folds = min(5, len(request.samples) // 2)
        n_folds = max(2, n_folds)

        best_model = Pipeline([
            ("scaler", StandardScaler()),
            ("model", Ridge(alpha=10.0)),
        ])

        best_cv = _cv_score(best_model, X, y, n_folds)
        best_name = "Ridge"
        best_mae = best_cv.mae_mean

        best_model.fit(X, y)

        underlying = best_model
        if hasattr(underlying, "named_steps"):
            underlying = underlying.named_steps.get("model", underlying)
        importances = _feature_importances(underlying)

        # Persist per-athlete
        uid = request.user_id
        _MODEL_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(best_model, _model_path(uid))
        meta = {
            "best_model": best_name,
            "best_mae": best_mae,
            "cv_scores": best_cv,
            "feature_importances": importances,
            "training_samples": len(request.samples),
            "model_version": MODEL_VERSION,
            "user_id": uid,
        }
        joblib.dump(meta, _meta_path(uid))

        self._models[uid] = best_model
        self._metas[uid]  = meta

        return TrainSrpeModelResponse(
            user_id=request.user_id,
            training_samples=len(request.samples),
            model_version=MODEL_VERSION,
            cv_scores=best_cv,
            feature_importances=importances,
            best_model=best_name,
            best_model_mae=round(best_mae, 3),
        )

    def _ensure_loaded(self, user_id: str) -> None:
        if user_id in self._models:
            return
        import joblib
        import logging
        logger = logging.getLogger(__name__)
        model_file = _model_path(user_id)
        meta_file  = _meta_path(user_id)
        if model_file.exists() and meta_file.exists():
            try:
                self._models[user_id] = joblib.load(model_file)
                self._metas[user_id]  = joblib.load(meta_file)
                logger.info("Lazy-loaded sRPE model for user %s", user_id)
            except Exception as exc:
                logger.warning("Failed to lazy-load sRPE model for %s: %s", user_id, exc)

    def has_model(self, user_id: str) -> bool:
        self._ensure_loaded(user_id)
        return user_id in self._models

    def predict(self, user_id: str, X: "np.ndarray") -> float | None:
        """Run inference with the athlete's personal model. Returns None if not trained."""
        self._ensure_loaded(user_id)
        model = self._models.get(user_id)
        if model is None:
            return None
        return float(model.predict(X)[0])

    def feature_importance(self, user_id: str) -> SrpeFeatureImportanceResponse:
        self._ensure_loaded(user_id)
        meta = self._metas.get(user_id)
        if meta is None:
            return SrpeFeatureImportanceResponse(
                user_id=user_id,
                model_trained=False,
                feature_importances=[],
                model_version=None,
            )
        return SrpeFeatureImportanceResponse(
            user_id=user_id,
            model_trained=True,
            feature_importances=meta.get("feature_importances", []),
            model_version=meta.get("model_version"),
        )
