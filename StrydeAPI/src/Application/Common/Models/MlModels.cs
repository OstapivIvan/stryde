namespace Stryde.Application.Common.Models;


public record MlLoadRequest(
    string UserId,
    int? SessionId,
    double DurationMinutes,
    double Rpe,
    int WorkoutType,
    double? AvgHeartRate,
    double? PeakHeartRate,
    double? TimeAbove85PctHrMaxMinutes,
    int? RestingHeartRate,
    int? MaxHeartRate,
    double? DistanceMeters,
    double? ElevationGainMeters,
    double? PaceVariabilityCoef,
    double? Atl7d,
    double? Ctl28d,
    int? SessionsLast7d
);

public record MlReadinessRequest(
    string UserId,
    double Atl7d,
    double Ctl28d,
    double Tsb,
    int SessionsLast7d,
    int SessionsLast3d,
    double? AvgRpeLast7d,
    double? TotalDurationLast7dMinutes,
    double? AvgRestingHrLast3d,
    int DaysSinceLastSession,
    bool HadRestDayYesterday,
    /// <summary>HR-corrected ATL (tracker sRPE). Null when no sessions have HR data.</summary>
    double? Atl7dTracker = null,
    double? Ctl28dTracker = null,
    double? TsbTracker = null
);

public record MlRecommendationRequest(
    string UserId,
    double ReadinessScore,
    double FatigueLevel,
    double Tsb,
    double Acwr,
    int SessionsLast7d,
    double? AvgRpeLast7d,
    List<int> PreferredWorkoutTypes,
    List<int> RecentWorkoutTypes,
    string AthleteGoal,
    /// <summary>Injury risk proxy 0–1 (derived from InjuryRiskProxy / 100).</summary>
    double? InjuryRisk = null,
    /// <summary>Intensity label of the athlete's most recent session.</summary>
    string? YesterdayIntensity = null,
    /// <summary>WorkoutType int of the athlete's most recent session.</summary>
    int? YesterdayWorkoutType = null,
    /// <summary>Session count per WorkoutType in the last 7 days.</summary>
    Dictionary<int, int>? SessionsPerType7d = null,
    /// <summary>Average session duration (minutes) per WorkoutType over 30-day history.</summary>
    Dictionary<int, double>? AvgDurationPerType = null,
    /// <summary>Average RPE per WorkoutType over 30-day history.</summary>
    Dictionary<int, double>? AvgRpePerType = null,
    /// <summary>Days since the athlete's last completed session.</summary>
    int DaysSinceLastSession = 0
);


public record MlConfidenceInterval(double Lower, double Upper);

public record MlLoadPrediction(
    string UserId,
    int? SessionId,
    double RefinedTrainingLoad,
    MlConfidenceInterval ConfidenceInterval,
    double FosterSrpe,
    double? TrackerSrpe,
    double MlAdjustmentFactor,
    string LoadCategory,
    string ModelVersion
);

public record MlReadinessPrediction(
    string UserId,
    double ReadinessScore,
    double FatigueLevel,
    double InjuryRiskProxy,
    string ReadinessLabel,
    string FatigueLabel,
    string RecoveryRecommendation,
    double Confidence,
    string ModelVersion
);

public record MlRecommendedWorkout(
    int Rank,
    int WorkoutType,
    string WorkoutTypeName,
    string Intensity,
    int SuggestedDurationMinutes,
    int[] SuggestedRpeRange,
    string Reason,
    double Score
);

public record MlWorkoutRecommendation(
    string UserId,
    List<MlRecommendedWorkout> Recommendations,
    string OverallAdvice,
    bool ShouldRest,
    string ModelVersion
);


public record MlSrpeTrainingSample(
    double DurationMinutes,
    double AthleteReportedRpe,
    double? AvgHeartRate,
    double? PeakHeartRate,
    double? TimeAbove85PctHrMaxMinutes,
    double? HrReserveRatio,
    double? PaceVariabilityCv,
    double? AerobicDecouplingPct,
    double? DistanceMeters,
    double? FosterSrpe,
    double? TrackerSrpe,
    double? EdwardsTrImp,
    double? LucyTrImp,
    double? RelativeEffort,
    int WorkoutType
);

public record MlTrainSrpeModelRequest(string UserId, List<MlSrpeTrainingSample> Samples);

public record MlModelCvScore(
    double MaeMean, double MaeStd,
    double RmseMean, double RmseStd,
    double R2Mean, double R2Std,
    int NFolds
);

public record MlFeatureImportanceItem(string Feature, double Importance, int Rank);

public record MlTrainSrpeModelResponse(
    string UserId,
    int TrainingSamples,
    string ModelVersion,
    MlModelCvScore CvScores,
    List<MlFeatureImportanceItem> FeatureImportances,
    string BestModel,
    double BestModelMae
);

public record MlSrpeFeatureImportanceResponse(
    string UserId,
    bool ModelTrained,
    List<MlFeatureImportanceItem> FeatureImportances,
    string? ModelVersion
);

// ── Personal calibration model (OLS: foster_srpe → tracker_srpe) ─────────────

public record MlPersonalCalibrationSample(double FosterSrpe, double TrackerSrpe);

public record MlTrainPersonalModelRequest(
    string AthleteId,
    List<MlPersonalCalibrationSample> Sessions
);

public record MlTrainPersonalModelResponse(
    string AthleteId,
    double Slope,
    double Intercept,
    double R2,
    int NSessions
);


/// <summary>
/// Request to predict RPE from HR/session features for a session where the athlete
/// did not log subjective RPE. Uses the per-athlete Ridge model if trained, otherwise
/// falls back to the HR-reserve formula (HRR × 10).
/// </summary>
public record MlPredictRpeRequest(
    string AthleteId,
    double DurationMinutes,
    double AvgHeartRate,
    double TimeAbove85PctHrMaxMinutes,
    double HrReserveRatio,
    double DistanceMeters,
    double TrackerSrpe,
    double EdwardsTrImp,
    double LucyTrImp,
    int WorkoutType
);

/// <summary>
/// Ridge-predicted RPE (1–10) for a session without athlete-reported RPE.
/// <c>ModelVersion</c> is "ridge-personal" when the trained model was used,
/// "fallback-hrr" when only the HR-reserve formula was available.
/// </summary>
public record MlPredictRpeResponse(
    string AthleteId,
    double PredictedRpe,
    string ModelVersion,
    double Confidence
);
