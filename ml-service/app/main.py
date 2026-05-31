"""Stryde ML Microservice — FastAPI application entry point."""
from __future__ import annotations

from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from prometheus_client import Counter, Histogram, generate_latest, CONTENT_TYPE_LATEST
from starlette.responses import Response

import numpy as np

from app.schemas import (
    ModelStatusResponse,
    PredictLoadRequest,
    PredictLoadResponse,
    PredictReadinessRequest,
    PredictReadinessResponse,
    PredictRpeRequest,
    PredictRpeResponse,
    RecommendWorkoutRequest,
    RecommendWorkoutResponse,
    SrpeFeatureImportanceRequest,
    SrpeFeatureImportanceResponse,
    TrainPersonalModelRequest,
    TrainPersonalModelResponse,
    TrainSrpeModelRequest,
    TrainSrpeModelResponse,
)
from app.services.model_registry import ModelRegistry


structlog.configure(
    processors=[
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.stdlib.add_log_level,
        structlog.dev.ConsoleRenderer(),
    ],
    wrapper_class=structlog.BoundLogger,
    logger_factory=structlog.PrintLoggerFactory(),
)
log = structlog.get_logger(__name__)


REQUEST_COUNT = Counter("ml_requests_total", "Total ML inference requests", ["endpoint", "status"])
REQUEST_LATENCY = Histogram("ml_request_duration_seconds", "ML inference latency", ["endpoint"])



registry = ModelRegistry()


@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("ml_service.startup", message="Loading ML models...")
    registry.load()
    log.info("ml_service.ready", models_loaded=registry.is_ready())
    yield
    log.info("ml_service.shutdown")


app = FastAPI(
    title="Stryde ML Service",
    description="Adaptive training intelligence: load prediction, readiness forecasting, workout recommendations",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    log.error("unhandled_error", path=str(request.url), error=str(exc), exc_info=True)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok", "models_loaded": registry.is_ready()}


@app.get("/metrics", include_in_schema=False)
async def metrics():
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


@app.get("/status", response_model=ModelStatusResponse)
async def status():
    return registry.status()


@app.post("/predict-load", response_model=PredictLoadResponse)
async def predict_load(request: PredictLoadRequest):
    """
    Predict refined training load score for a completed workout session.

    Improves on the classic Foster sRPE (RPE × Duration) by incorporating
    heart rate data, pace variability, elevation, and historical load context.
    Returns a confidence interval so the .NET backend can flag uncertain predictions.
    """
    if not registry.is_ready():
        raise HTTPException(503, detail="Models not yet loaded")

    with REQUEST_LATENCY.labels("predict_load").time():
        try:
            result = registry.load_predictor.predict(request, srpe_service=registry.srpe_research)
            REQUEST_COUNT.labels("predict_load", "ok").inc()
            return result
        except Exception as exc:
            REQUEST_COUNT.labels("predict_load", "error").inc()
            log.error("predict_load.error", user=request.user_id, error=str(exc))
            raise HTTPException(500, detail=str(exc)) from exc


@app.post("/predict-readiness", response_model=PredictReadinessResponse)
async def predict_readiness(request: PredictReadinessRequest):
    """
    Predict athlete readiness, fatigue level, and injury risk proxy for the next training day.

    Inputs are training load metrics (ATL/CTL/TSB), recent session history, and optional
    resting heart rate trend. Outputs a 0–100 readiness score with human-readable labels.
    """
    if not registry.is_ready():
        raise HTTPException(503, detail="Models not yet loaded")

    with REQUEST_LATENCY.labels("predict_readiness").time():
        try:
            result = registry.readiness_assessor.assess(request)
            REQUEST_COUNT.labels("predict_readiness", "ok").inc()
            return result
        except Exception as exc:
            REQUEST_COUNT.labels("predict_readiness", "error").inc()
            log.error("predict_readiness.error", user=request.user_id, error=str(exc))
            raise HTTPException(500, detail=str(exc)) from exc


@app.post("/recommend-workout", response_model=RecommendWorkoutResponse)
async def recommend_workout(request: RecommendWorkoutRequest):
    """
    Generate ranked workout recommendations for the next training session.

    Combines rule-based logic (rest when TSB is critically low, avoid repeated
    high-intensity on consecutive days) with an ML scoring layer that ranks
    workout types by predicted training benefit given current readiness.
    """
    if not registry.is_ready():
        raise HTTPException(503, detail="Models not yet loaded")

    with REQUEST_LATENCY.labels("recommend_workout").time():
        try:
            result = registry.recommender.recommend(request)
            REQUEST_COUNT.labels("recommend_workout", "ok").inc()
            return result
        except Exception as exc:
            REQUEST_COUNT.labels("recommend_workout", "error").inc()
            log.error("recommend_workout.error", user=request.user_id, error=str(exc))
            raise HTTPException(500, detail=str(exc)) from exc


@app.post("/train-srpe-model", response_model=TrainSrpeModelResponse)
async def train_srpe_model(request: TrainSrpeModelRequest):
    """
    Train a regression model to predict sRPE from session features.

    Compares LinearRegression, RandomForest, and XGBoost using 5-fold CV.
    Returns cross-validation MAE/RMSE/R² and feature importances for the
    best model. The trained model is persisted for /srpe-feature-importance.

    Requires at least 5 sessions with athlete-reported RPE.
    """
    if not registry.is_ready():
        raise HTTPException(503, detail="Models not yet loaded")

    with REQUEST_LATENCY.labels("train_srpe_model").time():
        try:
            result = registry.srpe_research.train(request)
            REQUEST_COUNT.labels("train_srpe_model", "ok").inc()
            return result
        except Exception as exc:
            REQUEST_COUNT.labels("train_srpe_model", "error").inc()
            log.error("train_srpe_model.error", user=request.user_id, error=str(exc))
            raise HTTPException(500, detail=str(exc)) from exc


@app.post("/train-personal", response_model=TrainPersonalModelResponse)
async def train_personal_model(request: TrainPersonalModelRequest):
    """
    Fit a personal OLS calibration: foster_srpe → tracker_srpe for one athlete.

    Requires at least 35 sessions with both sRPE measures. Uses numpy polyfit
    (degree=1) and returns slope, intercept, and R² so the .NET backend can
    apply the model per-session without calling the ML service at inference time.
    """
    if len(request.sessions) < 35:
        raise HTTPException(422, detail=f"Need ≥35 sessions, got {len(request.sessions)}")

    x = np.array([s.foster_srpe for s in request.sessions], dtype=float)
    y = np.array([s.tracker_srpe for s in request.sessions], dtype=float)

    slope, intercept = np.polyfit(x, y, 1)

    # R² = 1 - SS_res / SS_tot
    y_hat = slope * x + intercept
    ss_res = float(np.sum((y - y_hat) ** 2))
    ss_tot = float(np.sum((y - y.mean()) ** 2))
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 else 0.0

    return TrainPersonalModelResponse(
        athlete_id=request.athlete_id,
        slope=float(slope),
        intercept=float(intercept),
        r2=round(r2, 4),
        n_sessions=len(request.sessions),
    )


@app.post("/srpe-feature-importance", response_model=SrpeFeatureImportanceResponse)
async def srpe_feature_importance(request: SrpeFeatureImportanceRequest):
    """
    Return feature importances from the last trained sRPE model for this user.

    Returns empty if /train-srpe-model has not been called yet.
    Feature importance shows which metrics (HR, pace variability, TRIMP methods, etc.)
    most strongly predict the athlete's subjective RPE — key finding for the diploma thesis.
    """
    if not registry.is_ready():
        raise HTTPException(503, detail="Models not yet loaded")

    return registry.srpe_research.feature_importance(request.user_id)


@app.post("/predict-rpe", response_model=PredictRpeResponse)
async def predict_rpe(request: PredictRpeRequest):
    """
    Predict perceived RPE for an HR-only session (no athlete-reported RPE available).

    Uses the per-athlete Ridge regression model trained via /train-srpe-model when
    available (9 HR/session features, Ridge alpha=10, StandardScaler). Falls back to
    the HR-reserve formula (HRR × 10) when no personal model exists yet.

    Call /train-srpe-model first with the athlete's RPE-logged sessions to unlock
    the personalised Ridge estimate. Minimum 5 sessions required for training.
    """
    if not registry.is_ready():
        raise HTTPException(503, detail="Models not yet loaded")

    with REQUEST_LATENCY.labels("predict_rpe").time():
        try:
            result = _predict_rpe(request)
            REQUEST_COUNT.labels("predict_rpe", "ok").inc()
            return result
        except Exception as exc:
            REQUEST_COUNT.labels("predict_rpe", "error").inc()
            log.error("predict_rpe.error", athlete=request.athlete_id, error=str(exc))
            raise HTTPException(500, detail=str(exc)) from exc


def _predict_rpe(request: PredictRpeRequest) -> PredictRpeResponse:
    """
    Build the 9-feature vector used by the per-athlete Ridge model and run inference.
    Feature layout mirrors SrpeResearchService.FEATURE_NAMES.
    """
    from app.services.srpe_research import FEATURE_NAMES

    dur = request.duration_minutes

    features = np.array([[
        dur,
        request.avg_heart_rate,
        request.time_above_85pct_hrmax_minutes,
        request.hr_reserve_ratio,
        request.distance_meters / 1000.0,          # km — same normalisation as training
        request.tracker_srpe / dur if dur > 0 else 0.0,
        request.edwards_trimp / dur if dur > 0 else 0.0,
        request.lucy_trimp / dur if dur > 0 else 0.0,
        float(request.workout_type),
    ]], dtype=np.float32)

    assert features.shape[1] == len(FEATURE_NAMES), (
        f"Feature vector length {features.shape[1]} != {len(FEATURE_NAMES)}"
    )

    athlete_id = request.athlete_id
    predicted = registry.srpe_research.predict(athlete_id, features)

    if predicted is not None:
        # Model outputs RPE on 1–10 scale; clamp to valid range
        rpe = float(np.clip(predicted, 1.0, 10.0))
        return PredictRpeResponse(
            athlete_id=athlete_id,
            predicted_rpe=round(rpe, 2),
            model_version="ridge-personal",
            confidence=0.9,
        )

    # ── Fallback: HR-reserve ratio × 10 (same as tracker formula baseline) ──
    rpe_fallback = float(np.clip(request.hr_reserve_ratio * 10.0, 1.0, 10.0))
    return PredictRpeResponse(
        athlete_id=athlete_id,
        predicted_rpe=round(rpe_fallback, 2),
        model_version="fallback-hrr",
        confidence=0.5,
    )
