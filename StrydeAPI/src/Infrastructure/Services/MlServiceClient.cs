using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Stryde.Infrastructure.Services;

/// <summary>
/// HTTP client for the Python FastAPI ML microservice.
/// Base URL is configured via "MlService:BaseUrl" (default: http://ml-service:8000).
/// All methods catch exceptions and return null so the API degrades gracefully
/// when the ML service is unavailable (e.g. during local dev without Docker).
/// </summary>
public class MlServiceClient(
    HttpClient httpClient,
    ILogger<MlServiceClient> logger) : IMlIntelligenceService
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };


    public async Task<MlLoadPrediction?> PredictLoadAsync(
        MlLoadRequest req,
        CancellationToken cancellationToken = default)
    {
        var body = new
        {
            user_id = req.UserId,
            session_id = req.SessionId,
            duration_minutes = req.DurationMinutes,
            rpe = req.Rpe,
            workout_type = req.WorkoutType,
            avg_heart_rate = req.AvgHeartRate,
            peak_heart_rate = req.PeakHeartRate,
            time_above_85pct_hrmax_minutes = req.TimeAbove85PctHrMaxMinutes,
            resting_heart_rate = req.RestingHeartRate,
            max_heart_rate = req.MaxHeartRate,
            distance_meters = req.DistanceMeters,
            elevation_gain_meters = req.ElevationGainMeters,
            pace_variability_coef = req.PaceVariabilityCoef,
            atl_7d = req.Atl7d,
            ctl_28d = req.Ctl28d,
            sessions_last_7d = req.SessionsLast7d,
        };

        var dto = await PostAsync<MlLoadPredictionDto>(
            "/predict-load", body, cancellationToken);
        return dto is null ? null : MapLoad(dto);
    }

    public async Task<MlReadinessPrediction?> PredictReadinessAsync(
        MlReadinessRequest req,
        CancellationToken cancellationToken = default)
    {
        var body = new
        {
            user_id = req.UserId,
            atl_7d = req.Atl7d,
            ctl_28d = req.Ctl28d,
            tsb = req.Tsb,
            sessions_last_7d = req.SessionsLast7d,
            sessions_last_3d = req.SessionsLast3d,
            avg_rpe_last_7d = req.AvgRpeLast7d,
            total_duration_last_7d_minutes = req.TotalDurationLast7dMinutes,
            avg_resting_hr_last_3d = req.AvgRestingHrLast3d,
            days_since_last_session = req.DaysSinceLastSession,
            had_rest_day_yesterday = req.HadRestDayYesterday,
            atl_7d_tracker = req.Atl7dTracker,
            ctl_28d_tracker = req.Ctl28dTracker,
            tsb_tracker = req.TsbTracker,
        };

        var dto = await PostAsync<MlReadinessPredictionDto>(
            "/predict-readiness", body, cancellationToken);
        return dto is null ? null : MapReadiness(dto);
    }

    public async Task<MlWorkoutRecommendation?> GetRecommendationsAsync(
        MlRecommendationRequest req,
        CancellationToken cancellationToken = default)
    {
        var body = new
        {
            user_id = req.UserId,
            readiness_score = req.ReadinessScore,
            fatigue_level = req.FatigueLevel,
            tsb = req.Tsb,
            acwr = req.Acwr,
            sessions_last_7d = req.SessionsLast7d,
            avg_rpe_last_7d = req.AvgRpeLast7d,
            preferred_workout_types = req.PreferredWorkoutTypes,
            recent_workout_types = req.RecentWorkoutTypes,
            athlete_goal = req.AthleteGoal,
            // v1.3.0 extended context
            injury_risk = req.InjuryRisk,
            yesterday_intensity = req.YesterdayIntensity,
            yesterday_workout_type = req.YesterdayWorkoutType,
            sessions_per_type_7d = req.SessionsPerType7d,
            avg_duration_per_type = req.AvgDurationPerType,
            avg_rpe_per_type = req.AvgRpePerType,
            days_since_last_session = req.DaysSinceLastSession,
        };

        var dto = await PostAsync<MlRecommendationDto>(
            "/recommend-workout", body, cancellationToken);
        return dto is null ? null : MapRecommendation(dto);
    }

    public async Task<MlTrainSrpeModelResponse?> TrainSrpeModelAsync(
        MlTrainSrpeModelRequest req,
        CancellationToken cancellationToken = default)
    {
        var body = new
        {
            user_id = req.UserId,
            samples = req.Samples.Select(s => new
            {
                duration_minutes = s.DurationMinutes,
                athlete_reported_rpe = s.AthleteReportedRpe,
                avg_heart_rate = s.AvgHeartRate,
                peak_heart_rate = s.PeakHeartRate,
                time_above_85pct_hrmax_minutes = s.TimeAbove85PctHrMaxMinutes,
                hr_reserve_ratio = s.HrReserveRatio,
                pace_variability_cv = s.PaceVariabilityCv,
                aerobic_decoupling_pct = s.AerobicDecouplingPct,
                distance_meters = s.DistanceMeters,
                foster_srpe = s.FosterSrpe,
                tracker_srpe = s.TrackerSrpe,
                edwards_trimp = s.EdwardsTrImp,
                lucy_trimp = s.LucyTrImp,
                relative_effort = s.RelativeEffort,
                workout_type = s.WorkoutType,
            }).ToList()
        };

        var dto = await PostAsync<MlTrainSrpeModelDto>("/train-srpe-model", body, cancellationToken);
        return dto is null ? null : new MlTrainSrpeModelResponse(
            UserId: dto.UserId,
            TrainingSamples: dto.TrainingSamples,
            ModelVersion: dto.ModelVersion,
            CvScores: new MlModelCvScore(
                dto.CvScores.MaeMean, dto.CvScores.MaeStd,
                dto.CvScores.RmseMean, dto.CvScores.RmseStd,
                dto.CvScores.R2Mean, dto.CvScores.R2Std,
                dto.CvScores.NFolds),
            FeatureImportances: dto.FeatureImportances
                .Select(f => new MlFeatureImportanceItem(f.Feature, f.Importance, f.Rank))
                .ToList(),
            BestModel: dto.BestModel,
            BestModelMae: dto.BestModelMae);
    }

    public async Task<MlSrpeFeatureImportanceResponse?> GetSrpeFeatureImportanceAsync(
        string userId,
        CancellationToken cancellationToken = default)
    {
        var body = new { user_id = userId };
        var dto = await PostAsync<MlSrpeFeatureImportanceDto>(
            "/srpe-feature-importance", body, cancellationToken);
        return dto is null ? null : new MlSrpeFeatureImportanceResponse(
            UserId: dto.UserId,
            ModelTrained: dto.ModelTrained,
            FeatureImportances: dto.FeatureImportances
                .Select(f => new MlFeatureImportanceItem(f.Feature, f.Importance, f.Rank))
                .ToList(),
            ModelVersion: dto.ModelVersion);
    }

    public async Task<MlPredictRpeResponse?> PredictRpeAsync(
        MlPredictRpeRequest req,
        CancellationToken cancellationToken = default)
    {
        var body = new
        {
            athlete_id = req.AthleteId,
            duration_minutes = req.DurationMinutes,
            avg_heart_rate = req.AvgHeartRate,
            time_above_85pct_hrmax_minutes = req.TimeAbove85PctHrMaxMinutes,
            hr_reserve_ratio = req.HrReserveRatio,
            distance_meters = req.DistanceMeters,
            tracker_srpe = req.TrackerSrpe,
            edwards_trimp = req.EdwardsTrImp,
            lucy_trimp = req.LucyTrImp,
            workout_type = req.WorkoutType,
        };
        var dto = await PostAsync<MlPredictRpeDto>("/predict-rpe", body, cancellationToken);
        return dto is null ? null : new MlPredictRpeResponse(
            AthleteId: dto.AthleteId,
            PredictedRpe: dto.PredictedRpe,
            ModelVersion: dto.ModelVersion,
            Confidence: dto.Confidence);
    }


    private async Task<T?> PostAsync<T>(
        string path, object body, CancellationToken ct) where T : class
    {
        try
        {
            var response = await httpClient.PostAsJsonAsync(path, body, JsonOpts, ct);
            if (!response.IsSuccessStatusCode)
            {
                var err = await response.Content.ReadAsStringAsync(ct);
                logger.LogWarning("ML service {Path} returned {Status}: {Error}",
                    path, response.StatusCode, err);
                return null;
            }
            return await response.Content.ReadFromJsonAsync<T>(JsonOpts, ct);
        }
        catch (HttpRequestException ex)
        {
            logger.LogWarning(ex, "ML service unreachable at {Path} — degrading gracefully", path);
            return null;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "ML service call failed at {Path}", path);
            return null;
        }
    }


    private static MlLoadPrediction MapLoad(MlLoadPredictionDto d) => new(
        UserId: d.UserId,
        SessionId: d.SessionId,
        RefinedTrainingLoad: d.RefinedTrainingLoad,
        ConfidenceInterval: new MlConfidenceInterval(
            d.ConfidenceInterval.Lower, d.ConfidenceInterval.Upper),
        FosterSrpe: d.FosterSrpe,
        TrackerSrpe: d.TrackerSrpe,
        MlAdjustmentFactor: d.MlAdjustmentFactor,
        LoadCategory: d.LoadCategory,
        ModelVersion: d.ModelVersion
    );

    private static MlReadinessPrediction MapReadiness(MlReadinessPredictionDto d) => new(
        UserId: d.UserId,
        ReadinessScore: d.ReadinessScore,
        FatigueLevel: d.FatigueLevel,
        InjuryRiskProxy: d.InjuryRiskProxy,
        ReadinessLabel: d.ReadinessLabel,
        FatigueLabel: d.FatigueLabel,
        RecoveryRecommendation: d.RecoveryRecommendation,
        Confidence: d.Confidence,
        ModelVersion: d.ModelVersion
    );

    private static MlWorkoutRecommendation MapRecommendation(MlRecommendationDto d) => new(
        UserId: d.UserId,
        Recommendations: d.Recommendations.Select(r => new MlRecommendedWorkout(
            Rank: r.Rank,
            WorkoutType: r.WorkoutType,
            WorkoutTypeName: r.WorkoutTypeName,
            Intensity: r.Intensity,
            SuggestedDurationMinutes: r.SuggestedDurationMinutes,
            SuggestedRpeRange: r.SuggestedRpeRange,
            Reason: r.Reason,
            Score: r.Score
        )).ToList(),
        OverallAdvice: d.OverallAdvice,
        ShouldRest: d.ShouldRest,
        ModelVersion: d.ModelVersion
    );


    private record CiDto(double Lower, double Upper);

    private record MlLoadPredictionDto(
        string UserId, int? SessionId,
        double RefinedTrainingLoad, CiDto ConfidenceInterval,
        double FosterSrpe, double? TrackerSrpe,
        double MlAdjustmentFactor, string LoadCategory, string ModelVersion);

    private record MlReadinessPredictionDto(
        string UserId, double ReadinessScore, double FatigueLevel,
        double InjuryRiskProxy, string ReadinessLabel, string FatigueLabel,
        string RecoveryRecommendation, double Confidence, string ModelVersion);

    private record WorkoutDto(
        int Rank, int WorkoutType, string WorkoutTypeName,
        string Intensity, int SuggestedDurationMinutes,
        int[] SuggestedRpeRange, string Reason, double Score);

    private record MlRecommendationDto(
        string UserId, List<WorkoutDto> Recommendations,
        string OverallAdvice, bool ShouldRest, string ModelVersion);

    private record CvScoreDto(
        double MaeMean, double MaeStd,
        double RmseMean, double RmseStd,
        double R2Mean, double R2Std,
        int NFolds);

    private record FeatureImportanceDto(string Feature, double Importance, int Rank);

    private record MlTrainSrpeModelDto(
        string UserId, int TrainingSamples, string ModelVersion,
        CvScoreDto CvScores, List<FeatureImportanceDto> FeatureImportances,
        string BestModel, double BestModelMae);

    private record MlSrpeFeatureImportanceDto(
        string UserId, bool ModelTrained,
        List<FeatureImportanceDto> FeatureImportances, string? ModelVersion);

    private record MlPredictRpeDto(
        string AthleteId, double PredictedRpe, string ModelVersion, double Confidence);
}
