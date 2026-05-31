namespace Stryde.Application.Athletes.Queries.GetAthleteReadiness;

public record AthleteReadinessVm(
    string UserId,
    double ReadinessScore,
    double FatigueLevel,
    double InjuryRiskProxy,
    string ReadinessLabel,
    string FatigueLabel,
    string? RecoveryRecommendation,
    double Confidence,
    double Atl7d,
    double Ctl28d,
    double Tsb,
    string ModelVersion
);
