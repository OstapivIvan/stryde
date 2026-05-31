"""
Central model registry — owns the lifecycle of all predictors.
Loaded once at application startup via FastAPI lifespan.
"""
from __future__ import annotations

from app.schemas import ModelStatusResponse
from app.services.load_predictor import LoadPredictor
from app.services.readiness_assessor import ReadinessAssessor
from app.services.recommender import WorkoutRecommender
from app.services.srpe_research import SrpeResearchService


class ModelRegistry:
    def __init__(self) -> None:
        self.load_predictor = LoadPredictor()
        self.readiness_assessor = ReadinessAssessor()
        self.recommender = WorkoutRecommender()
        self.srpe_research = SrpeResearchService()
        self._ready = False

    def load(self) -> None:
        self.load_predictor.load()
        self.readiness_assessor.load()
        self.recommender.load()
        self.srpe_research.load()
        self._ready = True

    def is_ready(self) -> bool:
        return self._ready

    def status(self) -> ModelStatusResponse:
        return ModelStatusResponse(
            load_model_version=self.load_predictor.version,
            readiness_model_version=self.readiness_assessor.version,
            models_loaded=self._ready,
            training_samples=None,
        )
