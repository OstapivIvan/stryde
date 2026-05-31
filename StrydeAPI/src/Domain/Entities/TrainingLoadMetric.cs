using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

public class TrainingLoadMetric : BaseAuditableEntity
{
    public required string UserId { get; set; }

    public int WorkoutSessionId { get; set; }

    public WorkoutSession? WorkoutSession { get; set; }

    /// <summary>Classic Foster sRPE = RPE × Duration.</summary>
    public double SRpe { get; set; }

    /// <summary>
    /// Personalised sRPE from the per-athlete Ridge model: predicted_rpe × duration.
    /// Null until the Ridge model is trained (≥10 RPE+HR sessions) and HR data is recorded.
    /// This is the highest-confidence load estimate for the session.
    /// </summary>
    public double? PersonalSrpe { get; set; }

    /// <summary>Estimated RPE from heart rate: Ridge model → HR-reserve formula fallback.</summary>
    public double? RpeEstimate { get; set; }

    /// <summary>Intensity factor: 1 + (TimeHR>85% / Duration).</summary>
    public double? IntensityFactor { get; set; }

    /// <summary>Extended tracker sRPE = RPE_est × Duration × IntensityFactor.</summary>
    public double? SRpeTracker { get; set; }

    /// <summary>Acute Training Load (7-day rolling sRPE sum).</summary>
    public double? AcuteTrainingLoad { get; set; }

    /// <summary>Chronic Training Load (28-day rolling sRPE average × 7).</summary>
    public double? ChronicTrainingLoad { get; set; }

    /// <summary>Training Stress Balance = CTL - ATL.</summary>
    public double? TrainingStressBalance { get; set; }

    /// <summary>Bannister TRIMP-based Relative Effort score (scaled, Strava-comparable).</summary>
    public double? RelativeEffort { get; set; }

    /// <summary>Edward's TRIMP (fixed zone weights 1-5). Comparable to Bannister for benchmarking.</summary>
    public double? EdwardsTrImp { get; set; }

    /// <summary>Lucy's (individualised) TRIMP using personal HR reserve ratio.</summary>
    public double? LucyTrImp { get; set; }

    /// <summary>Pace Coefficient of Variation (%) from GPS route points. Null for non-GPS sessions.</summary>
    public double? PaceVariabilityCv { get; set; }

    /// <summary>Aerobic decoupling % (Pa:Hr drift between 1st and 2nd half). Null for non-GPS sessions.</summary>
    public double? AerobicDecouplingPct { get; set; }

    /// <summary>JSON-serialised HR zone distribution (minutes in Z1–Z5).</summary>
    public string? HrZonesJson { get; set; }

    public DateTimeOffset CalculatedAt { get; set; } = DateTimeOffset.UtcNow;
}
