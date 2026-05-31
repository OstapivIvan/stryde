namespace Stryde.Application.Common.Models;

public record SrpeTrackerResult(
    double RpeEstimate,
    double IntensityFactor,
    double SRpeTracker
);

public record TrackerSrpeInput(
    double AverageHeartRate,
    int RestingHeartRate,
    int MaxHeartRate,
    double TimeAbove85PercentHRmaxMinutes,
    int DurationMinutes
);

/// <summary>Input for Bannister TRIMP-based Relative Effort calculation.</summary>
public record RelativeEffortInput(
    double AverageHeartRate,
    double PeakHeartRate,
    int RestingHeartRate,
    int MaxHeartRate,
    double TimeAbove85PercentHRmaxMinutes,
    int DurationMinutes
);

/// <summary>HR time distribution across five zones (minutes in each zone).</summary>
public record HrZoneDistribution(
    double Zone1Minutes,
    double Zone2Minutes,
    double Zone3Minutes,
    double Zone4Minutes,
    double Zone5Minutes
);

/// <summary>Result of Relative Effort calculation.</summary>
public record RelativeEffortResult(
    double RelativeEffort,
    HrZoneDistribution Zones
);

//  Edwards TRIMP 

/// <summary>
/// Input for Edward's TRIMP: requires HR zone minutes.
/// Zone boundaries are at 50/60/70/80/90 % HRmax.
/// </summary>
public record EdwardsTrImpInput(
    HrZoneDistribution Zones
);

/// <summary>Edward's TRIMP = Σ (zone_minutes × zone_weight), weights 1-5.</summary>
public record EdwardsTrImpResult(double Trimp);

// Lucy (Individualised) TRIMP 
/// <summary>
/// Input for Lucy's individualised TRIMP.
/// Uses the athlete's personal HRrest / HRmax for the HR reserve ratio.
/// </summary>
public record LucyTrImpInput(
    double AverageHeartRate,
    int RestingHeartRate,
    int MaxHeartRate,
    int DurationMinutes
);

/// <summary>
/// Lucy's TRIMP = D × HRreserveRatio × e^(b × HRreserveRatio)
/// where b = 1.67 for females or 1.92 for males (default: 1.92).
/// </summary>
public record LucyTrImpResult(double HrReserveRatio, double Trimp);


/// <summary>
/// One pace sample from a GPS route point (seconds per km).
/// Calculated from adjacent route points: 1000 / (distance_m / elapsed_s).
/// </summary>
public record PaceSample(double PaceSecPerKm);

public record PaceVariabilityResult(
    double MeanPaceSecPerKm,
    double StdDevPaceSecPerKm,
    /// <summary>Coefficient of Variation = SD / Mean × 100. Higher = less steady.</summary>
    double CoefficientOfVariationPct
);

/// <summary>
/// Input for aerobic decoupling: first and second half pace and HR averages.
/// Derived from the GPS route point sequence.
/// </summary>
public record AerobicDecouplingInput(
    double FirstHalfAvgPaceSecPerKm,
    double SecondHalfAvgPaceSecPerKm,
    double FirstHalfAvgHr,
    double SecondHalfAvgHr
);

/// <summary>
/// Aerobic Decoupling (Pa:Hr drift) — how much HR increases relative to pace in the 2nd half.
/// Values below 5% indicate good aerobic fitness for the given intensity.
/// </summary>
public record AerobicDecouplingResult(
    double PaHrRatioFirst,
    double PaHrRatioSecond,
    double DecouplingPct
);
