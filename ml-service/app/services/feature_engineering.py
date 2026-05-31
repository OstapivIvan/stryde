"""
Feature engineering shared across all ML models.

All feature vectors are numpy arrays with a fixed, documented column order
so scikit-learn pipelines remain stable across serialization/deserialization.
"""
from __future__ import annotations
import numpy as np

from app.schemas import PredictLoadRequest, PredictReadinessRequest

# Workout type index → column name (0=Running … 9=Other)
_WORKOUT_TYPE_NAMES = [
    "wt_running", "wt_cycling", "wt_swimming", "wt_weight_training",
    "wt_hiit", "wt_yoga", "wt_walking", "wt_rowing", "wt_crossfit", "wt_other",
]
_N_WORKOUT_TYPES = len(_WORKOUT_TYPE_NAMES)


def _one_hot_workout(wt: int) -> list[float]:
    idx = max(0, min(wt, _N_WORKOUT_TYPES - 1))
    return [1.0 if i == idx else 0.0 for i in range(_N_WORKOUT_TYPES)]



LOAD_FEATURE_NAMES = [
    # Core session (objective only — no athlete-reported RPE)
    "duration_minutes",
    # Workout type one-hot (10 categories: Running … Other)
    *_WORKOUT_TYPE_NAMES,
    # HR features (0 when missing)
    "avg_hr_pct_max",          # avg_hr / max_hr — normalised
    "time_above_85_frac",      # time_above_85 / duration
    "hr_reserve_frac",         # (avg_hr - resting_hr) / (max_hr - resting_hr)
    # Performance features
    "distance_per_minute",     # m/min
    "elevation_per_minute",    # m/min
    "pace_variability_coef",
    # Historical context
    "atl_7d",
    "ctl_28d",
    "tsb",                     # ctl - atl
    "acwr",                    # atl / ctl — acute:chronic workload ratio
    "sessions_last_7d",
    # Derived from objective HR data only
    "intensity_factor",        # 1 + time_above_85 / duration
    
]


def load_features(req: PredictLoadRequest) -> np.ndarray:
    """Return a (1, n_features) feature matrix for load prediction.

    Uses only objective fitness-tracker signals — no athlete-reported RPE.
    """
    max_hr = req.max_heart_rate or 190
    resting_hr = req.resting_heart_rate or 60

    avg_hr = req.avg_heart_rate or 0.0
    time85 = req.time_above_85pct_hrmax_minutes or 0.0
    duration = req.duration_minutes

    avg_hr_pct_max = avg_hr / max_hr if avg_hr else 0.0
    time_above_85_frac = time85 / duration if duration > 0 else 0.0
    hr_range = max_hr - resting_hr
    hr_reserve_frac = (avg_hr - resting_hr) / hr_range if hr_range > 0 and avg_hr else 0.0
    hr_reserve_frac = max(0.0, min(1.0, hr_reserve_frac))

    distance_per_min = (req.distance_meters or 0.0) / duration if duration > 0 else 0.0
    elevation_per_min = (req.elevation_gain_meters or 0.0) / duration if duration > 0 else 0.0
    pace_var = req.pace_variability_coef or 0.0

    atl = req.atl_7d or 0.0
    ctl = req.ctl_28d or 0.0
    tsb = ctl - atl
    acwr = req.acwr if req.acwr is not None else min(atl / (ctl + 1e-6), 3.0)
    sessions_7d = req.sessions_last_7d or 0

    intensity_factor = 1.0 + time_above_85_frac

    row = [
        duration,
        *_one_hot_workout(req.workout_type),
        avg_hr_pct_max,
        time_above_85_frac,
        hr_reserve_frac,
        distance_per_min,
        elevation_per_min,
        pace_var,
        atl,
        ctl,
        tsb,
        acwr,
        float(sessions_7d),
        intensity_factor,
    ]
    assert len(row) == len(LOAD_FEATURE_NAMES), \
        f"load_features row length {len(row)} != {len(LOAD_FEATURE_NAMES)}"
    return np.array(row, dtype=np.float64).reshape(1, -1)



READINESS_FEATURE_NAMES = [
    "atl_7d",
    "ctl_28d",
    "tsb",
    "tsb_normalised",          # tsb / (ctl + 1)  — relative stress balance
    "acwr",                    # acute:chronic workload ratio
    "sessions_last_7d",
    "sessions_last_3d",
    "avg_rpe_last_7d",
    "total_duration_last_7d",
    "hr_elevation_proxy",      # reserved; always 1.0 (no resting-HR data collected)
    "days_since_last_session",
    "had_rest_yesterday",
    "monotony",                # sessions_3d / sessions_7d — training spike risk
    "training_ramp_rate",      # (atl - ctl) / (ctl + 1)
]


def readiness_features(req: PredictReadinessRequest) -> np.ndarray:
    """Return a (1, n_features) feature matrix for readiness prediction."""
    atl = req.atl_7d
    ctl = req.ctl_28d
    tsb = req.tsb
    sessions_7d = req.sessions_last_7d
    sessions_3d = req.sessions_last_3d

    tsb_norm = tsb / (ctl + 1.0)

    # ACWR: use provided value if available, otherwise derive
    acwr = req.acwr if req.acwr is not None else min(atl / (ctl + 1e-6), 3.0)
    acwr = max(0.0, min(acwr, 3.0))

    hr_elev = 1.0  # resting-HR data not collected; feature held at neutral value

    monotony = sessions_3d / sessions_7d if sessions_7d > 0 else 0.0
    ramp_rate = (atl - ctl) / (ctl + 1.0)

    row = [
        atl,
        ctl,
        tsb,
        tsb_norm,
        acwr,
        float(sessions_7d),
        float(sessions_3d),
        req.avg_rpe_last_7d or 0.0,
        req.total_duration_last_7d_minutes or 0.0,
        hr_elev,
        float(req.days_since_last_session),
        float(req.had_rest_day_yesterday),
        monotony,
        ramp_rate,
    ]
    assert len(row) == len(READINESS_FEATURE_NAMES), \
        f"readiness_features row length {len(row)} != {len(READINESS_FEATURE_NAMES)}"
    return np.array(row, dtype=np.float64).reshape(1, -1)
