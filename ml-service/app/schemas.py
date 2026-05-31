"""Pydantic schemas for all ML service API endpoints."""
from __future__ import annotations
from typing import Literal
from pydantic import BaseModel, Field



class ConfidenceInterval(BaseModel):
    lower: float
    upper: float


class PredictLoadRequest(BaseModel):
    user_id: str
    session_id: int | None = None

    # Session features
    duration_minutes: float = Field(..., gt=0, le=600)
    rpe: float = Field(..., ge=1, le=10)
    workout_type: int = Field(..., ge=0, le=9,
        description="0=Running 1=Cycling 2=Swimming 3=WeightTraining 4=HIIT 5=Yoga 6=Walking 7=Rowing 8=CrossFit 9=Other")

    # Heart rate features (optional — absent for manual sessions)
    avg_heart_rate: float | None = Field(None, ge=30, le=220)
    peak_heart_rate: float | None = Field(None, ge=30, le=220)
    time_above_85pct_hrmax_minutes: float | None = Field(None, ge=0)
    resting_heart_rate: int | None = Field(None, ge=30, le=120)
    max_heart_rate: int | None = Field(None, ge=100, le=220)

    # Optional enrichment
    distance_meters: float | None = Field(None, ge=0)
    elevation_gain_meters: float | None = Field(None, ge=0)
    pace_variability_coef: float | None = Field(None, ge=0, le=1,
        description="Coefficient of variation of per-km pace (0=perfectly even)")

    # Historical context (last 7 days)
    atl_7d: float | None = Field(None, ge=0,
        description="Acute Training Load going into this session (7-day rolling)")
    ctl_28d: float | None = Field(None, ge=0,
        description="Chronic Training Load (28-day rolling average × 7)")
    sessions_last_7d: int | None = Field(None, ge=0)
    acwr: float | None = Field(None, ge=0, le=5,
        description="Acute:Chronic Workload Ratio (ATL/CTL). Safe zone 0.8–1.3, danger >1.5")


class PredictLoadResponse(BaseModel):
    user_id: str
    session_id: int | None

    # Primary outputs
    refined_training_load: float = Field(..., description="ML-refined training load score")
    confidence_interval: ConfidenceInterval

    # Breakdown
    foster_srpe: float = Field(..., description="Classic RPE × Duration")
    tracker_srpe: float | None = Field(None, description="HR-derived sRPE (if HR data available)")
    ml_adjustment_factor: float = Field(..., description="Multiplicative adjustment ML applies to Foster sRPE")

    # Interpretation
    load_category: Literal["very_low", "low", "moderate", "high", "very_high"]
    model_version: str



class PredictReadinessRequest(BaseModel):
    user_id: str

    # Training load context
    atl_7d: float = Field(..., ge=0, description="Current Acute Training Load")
    ctl_28d: float = Field(..., ge=0, description="Current Chronic Training Load")
    tsb: float = Field(..., description="Training Stress Balance = CTL - ATL")

    # Recent session context
    sessions_last_7d: int = Field(..., ge=0)
    sessions_last_3d: int = Field(..., ge=0)
    avg_rpe_last_7d: float | None = Field(None, ge=0, le=10)
    total_duration_last_7d_minutes: float | None = Field(None, ge=0)

    resting_heart_rate: int | None = Field(None, ge=30, le=120,
        description="User's typical resting HR baseline")

    # ACWR
    acwr: float | None = Field(None, ge=0, le=5,
        description="Acute:Chronic Workload Ratio. Safe zone 0.8–1.3, danger >1.5")

    # Tracker sRPE-based load (HR-corrected; optional — present when wearable data available)
    # Falls back to Foster values when null.
    atl_7d_tracker: float | None = Field(None, ge=0,
        description="HR-corrected ATL using tracker sRPE (SRpeTracker ?? SRpe)")
    ctl_28d_tracker: float | None = Field(None, ge=0,
        description="HR-corrected CTL using tracker sRPE")
    tsb_tracker: float | None = Field(None,
        description="HR-corrected TSB = CTL_tracker - ATL_tracker")

    # Subjective
    days_since_last_session: int = Field(..., ge=0)
    had_rest_day_yesterday: bool = False


class PredictReadinessResponse(BaseModel):
    user_id: str

    # Primary outputs (0–100)
    readiness_score: float = Field(..., ge=0, le=100)
    fatigue_level: float = Field(..., ge=0, le=100)
    injury_risk_proxy: float = Field(..., ge=0, le=100)

    # Interpretation
    readiness_label: Literal["very_low", "low", "moderate", "high", "optimal"]
    fatigue_label: Literal["fresh", "mild", "moderate", "high", "severe"]
    recovery_recommendation: str

    # Confidence
    confidence: float = Field(..., ge=0, le=1)
    model_version: str



class RecommendWorkoutRequest(BaseModel):
    user_id: str

    # Readiness context (can pass through from /predict-readiness output)
    readiness_score: float = Field(..., ge=0, le=100)
    fatigue_level: float = Field(..., ge=0, le=100)
    tsb: float

    # Training history context
    sessions_last_7d: int = Field(..., ge=0)
    avg_rpe_last_7d: float | None = Field(None, ge=0, le=10)
    preferred_workout_types: list[int] = Field(default_factory=list,
        description="User's preferred workout type ints (ranked by frequency)")
    recent_workout_types: list[int] = Field(default_factory=list,
        description="Workout types done in last 7 days")

    # Current load context
    acwr: float | None = Field(None, ge=0, le=5,
        description="Acute:Chronic Workload Ratio. Safe zone 0.8–1.3, danger >1.5")
    atl_7d: float | None = Field(None, ge=0, description="Acute Training Load")

    # Goals
    athlete_goal: Literal["base_fitness", "endurance", "strength", "performance", "recovery"] = "base_fitness"


    # Injury risk proxy 0–1 from /predict-readiness (0.7+ triggers impact penalties)
    injury_risk: float | None = Field(None, ge=0, le=1)

    # Intensity and type of the athlete's most recent session (hard/easy alternation)
    yesterday_intensity: str | None = Field(None,
        description="Intensity level of the last session: recovery/easy/moderate/tempo/interval/threshold")
    yesterday_workout_type: int | None = Field(None, ge=0, le=9,
        description="WorkoutType int of the last session")

    # Per-type session counts in last 7 days (monotony detection)
    sessions_per_type_7d: dict[int, int] = Field(default_factory=dict,
        description="Map of WorkoutType int → session count in last 7 days")

    # Per-type average duration in minutes over 30-day history (personalised duration)
    avg_duration_per_type: dict[int, float] = Field(default_factory=dict,
        description="Map of WorkoutType int → average session duration (minutes)")

    # Per-type average RPE over 30-day history (RPE feedback calibration)
    avg_rpe_per_type: dict[int, float] = Field(default_factory=dict,
        description="Map of WorkoutType int → average athlete RPE")

    # Days since the athlete's last completed session (0 = trained today)
    days_since_last_session: int = Field(0, ge=0)


class WorkoutRecommendation(BaseModel):
    rank: int
    workout_type: int
    workout_type_name: str
    intensity: Literal["recovery", "easy", "moderate", "tempo", "interval", "threshold"]
    suggested_duration_minutes: int
    suggested_rpe_range: tuple[int, int]
    reason: str
    score: float = Field(..., description="Internal recommendation score 0–1")


class RecommendWorkoutResponse(BaseModel):
    user_id: str
    recommendations: list[WorkoutRecommendation]
    overall_advice: str
    should_rest: bool
    model_version: str


class SrpeTrainingSample(BaseModel):
    """One workout session used for sRPE model training."""
    duration_minutes: float = Field(..., gt=0)
    athlete_reported_rpe: float = Field(..., ge=1, le=10,
        description="Ground truth: athlete's actual RPE after the session")

    # HR features (optional — absent for GPS-only or manual sessions)
    avg_heart_rate: float | None = Field(None, ge=30, le=220)
    peak_heart_rate: float | None = Field(None, ge=30, le=220)
    time_above_85pct_hrmax_minutes: float | None = Field(None, ge=0)
    hr_reserve_ratio: float | None = Field(None, ge=0, le=1,
        description="(HRavg - HRrest) / (HRmax - HRrest)")

    # GPS features (optional)
    pace_variability_cv: float | None = Field(None, ge=0,
        description="Coefficient of variation of pace (%)")
    aerobic_decoupling_pct: float | None = Field(None,
        description="Pa:Hr drift between 1st and 2nd half (%)")
    distance_meters: float | None = Field(None, ge=0)

    # Computed load features for comparison
    foster_srpe: float | None = Field(None, ge=0)
    tracker_srpe: float | None = Field(None, ge=0)
    edwards_trimp: float | None = Field(None, ge=0)
    lucy_trimp: float | None = Field(None, ge=0)
    relative_effort: float | None = Field(None, ge=0)

    # Context
    workout_type: int = Field(0, ge=0, le=9)


class TrainSrpeModelRequest(BaseModel):
    user_id: str
    samples: list[SrpeTrainingSample] = Field(..., min_length=5,
        description="Minimum 5 sessions with athlete-reported RPE required")


class FeatureImportanceItem(BaseModel):
    feature: str
    importance: float
    rank: int


class ModelCvScore(BaseModel):
    mae_mean: float
    mae_std: float
    rmse_mean: float
    rmse_std: float
    r2_mean: float
    r2_std: float
    n_folds: int


class TrainSrpeModelResponse(BaseModel):
    user_id: str
    training_samples: int
    model_version: str

    # Cross-validation metrics
    cv_scores: ModelCvScore

    # Which features matter most
    feature_importances: list[FeatureImportanceItem]

    # Best model name (LinearRegression / RandomForest / XGBoost)
    best_model: str
    best_model_mae: float


class SrpeFeatureImportanceRequest(BaseModel):
    user_id: str


class SrpeFeatureImportanceResponse(BaseModel):
    user_id: str
    model_trained: bool
    feature_importances: list[FeatureImportanceItem]
    model_version: str | None


class PersonalCalibrationSample(BaseModel):
    foster_srpe: float = Field(..., gt=0, description="Classic RPE × Duration")
    tracker_srpe: float = Field(..., gt=0, description="HR-derived sRPE")


class TrainPersonalModelRequest(BaseModel):
    athlete_id: str
    sessions: list[PersonalCalibrationSample] = Field(
        ..., min_length=35,
        description="Minimum 35 sessions with both sRPE measures required"
    )


class TrainPersonalModelResponse(BaseModel):
    athlete_id: str
    slope: float
    intercept: float
    r2: float
    n_sessions: int


class PredictRpeRequest(BaseModel):
    athlete_id: str

    # Session features
    duration_minutes: float = Field(..., gt=0, le=600)
    avg_heart_rate: float = Field(..., ge=30, le=220)
    time_above_85pct_hrmax_minutes: float = Field(0.0, ge=0)
    hr_reserve_ratio: float = Field(..., ge=0, le=1,
        description="(HRavg − HRrest) / (HRmax − HRrest)")
    distance_meters: float = Field(0.0, ge=0)

    # Pre-computed TRIMP values (used as normalised features /duration)
    tracker_srpe: float = Field(0.0, ge=0,
        description="HR-derived sRPE (will be divided by duration internally)")
    edwards_trimp: float = Field(0.0, ge=0,
        description="Edwards TRIMP (will be divided by duration internally)")
    lucy_trimp: float = Field(0.0, ge=0,
        description="Lucy TRIMP (will be divided by duration internally)")

    # Activity type
    workout_type: int = Field(0, ge=0, le=9,
        description="0=Running 1=Cycling 2=Swimming 3=WeightTraining 4=HIIT 5=Yoga 6=Walking 7=Rowing 8=CrossFit 9=Other")


class PredictRpeResponse(BaseModel):
    athlete_id: str
    predicted_rpe: float = Field(..., ge=1, le=10,
        description="Estimated RPE on the Borg CR-10 scale (1–10)")
    model_version: str = Field(...,
        description="'ridge-personal' when the trained model was used, 'fallback-hrr' otherwise")
    confidence: float = Field(..., ge=0, le=1,
        description="0.9 for personal model, 0.5 for formula fallback")



class ModelStatusResponse(BaseModel):
    load_model_version: str
    readiness_model_version: str
    models_loaded: bool
    training_samples: int | None
