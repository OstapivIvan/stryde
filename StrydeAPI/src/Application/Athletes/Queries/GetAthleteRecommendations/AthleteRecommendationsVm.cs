namespace Stryde.Application.Athletes.Queries.GetAthleteRecommendations;

public record AthleteRecommendationsVm(
    string UserId,
    double ReadinessScore,
    IReadOnlyList<RecommendedWorkoutDto> Recommendations,
    string OverallAdvice,
    bool ShouldRest,
    string ModelVersion
);

public record RecommendedWorkoutDto(
    int Rank,
    int WorkoutType,
    string WorkoutTypeName,
    string Intensity,
    int SuggestedDurationMinutes,
    int SuggestedRpeMin,
    int SuggestedRpeMax,
    string Reason,
    double Score
);
