using Stryde.Application.Common.Models;

namespace Stryde.Application.Common.Interfaces;

public interface ISrpeCalculationService
{
    /// <summary>
    /// Classic Foster method: sRPE = RPE × Duration (minutes).
    /// </summary>
    double CalculateFosterSRpe(int rpe, int durationMinutes);

    /// <summary>
    /// Extended tracker-based method using heart rate data.
    /// RPE_est = 10 × (HRavg - HRrest) / (HRmax - HRrest)
    /// IntensityFactor = 1 + (TimeHR>85% / Duration)
    /// sRPE_tracker = RPE_est × Duration × IntensityFactor
    /// </summary>
    SrpeTrackerResult CalculateTrackerSRpe(TrackerSrpeInput input);

    /// <summary>
    /// Bannister TRIMP-based Relative Effort score.
    /// Uses exponential HR zone weighting: TRIMP = D × HRratio × 0.64 × e^(1.92 × HRratio).
    /// Split calculation applied when TimeAbove85% data is available for higher accuracy.
    /// </summary>
    RelativeEffortResult CalculateRelativeEffort(RelativeEffortInput input);

    /// <summary>
    /// Edward's TRIMP — fixed zone weights (Z1=1, Z2=2, Z3=3, Z4=4, Z5=5).
    /// Simpler than Bannister but proven effective for training load monitoring.
    /// </summary>
    EdwardsTrImpResult CalculateEdwardsTrImp(EdwardsTrImpInput input);

    /// <summary>
    /// Lucy's (individualised) TRIMP — accounts for personal HRrest/HRmax via HR reserve ratio.
    /// More sensitive than Edwards for athletes with non-standard resting/max HR.
    /// </summary>
    LucyTrImpResult CalculateLucyTrImp(LucyTrImpInput input);

    /// <summary>
    /// Pace Variability — coefficient of variation of pace across GPS route points.
    /// High CV (>10%) indicates tempo changes; useful for interval session detection.
    /// </summary>
    PaceVariabilityResult CalculatePaceVariability(IReadOnlyList<PaceSample> samples);

    /// <summary>
    /// Aerobic Decoupling (Pa:Hr drift) — compares pace/HR ratio between first and second halves.
    /// Values below 5% indicate the athlete maintained aerobic efficiency throughout.
    /// </summary>
    AerobicDecouplingResult CalculateAerobicDecoupling(AerobicDecouplingInput input);
}
