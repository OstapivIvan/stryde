using Stryde.Application.Common.Models;

namespace Stryde.Application.Common.Interfaces;

/// <summary>
/// Client interface for the Python ML microservice.
/// All methods return <c>null</c> gracefully when the ML service is unreachable
/// so the .NET API degrades cleanly without errors.
/// </summary>
public interface IMlIntelligenceService
{
    /// <summary>
    /// Request a refined training load prediction for a completed session.
    /// Improves on Foster sRPE by incorporating HR, elevation, pace variability
    /// and historical ATL/CTL context.
    /// </summary>
    Task<MlLoadPrediction?> PredictLoadAsync(
        MlLoadRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Predict the athlete's readiness, fatigue level, and injury risk proxy
    /// for the next training day based on current training load state.
    /// </summary>
    Task<MlReadinessPrediction?> PredictReadinessAsync(
        MlReadinessRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Generate ranked workout recommendations for the next session based on
    /// current readiness, fatigue, history, and athlete goal.
    /// </summary>
    Task<MlWorkoutRecommendation?> GetRecommendationsAsync(
        MlRecommendationRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Train sRPE regression model on sessions where athlete reported actual RPE.
    /// Compares LinearRegression / RandomForest / XGBoost via 5-fold CV.
    /// Returns CV metrics (MAE, RMSE, R²) and feature importances.
    /// </summary>
    Task<MlTrainSrpeModelResponse?> TrainSrpeModelAsync(
        MlTrainSrpeModelRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Return feature importances from the last trained sRPE model.
    /// Key output for the diploma thesis: which features best predict actual RPE?
    /// </summary>
    Task<MlSrpeFeatureImportanceResponse?> GetSrpeFeatureImportanceAsync(
        string userId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Predict perceived RPE from HR/session features for a session where the athlete
    /// did not log subjective RPE. Uses the per-athlete Ridge model (trained via
    /// <see cref="TrainSrpeModelAsync"/>) when available; falls back to the HR-reserve
    /// formula otherwise.  Returns <c>null</c> when the ML service is unreachable.
    /// </summary>
    Task<MlPredictRpeResponse?> PredictRpeAsync(
        MlPredictRpeRequest request,
        CancellationToken cancellationToken = default);
}
