using Stryde.Domain.Common;
using Stryde.Domain.Enums;
using Stryde.Domain.Events;

namespace Stryde.Domain.Entities;

public class WorkoutSession : BaseAuditableEntity
{
    public required string UserId { get; set; }

    public int? WorkoutId { get; set; }

    public Workout? Workout { get; set; }

    /// <summary>Links this session to a specific program task (optional).</summary>
    public int? ProgramTaskId { get; set; }

    public ProgramTask? ProgramTask { get; set; }

    /// <summary>Denormalized name for standalone sessions (or external activity ID for tracker imports).</summary>
    public string? SessionName { get; set; }

    public WorkoutType WorkoutType { get; set; }

    public SessionStatus Status { get; set; } = SessionStatus.Planned;

    public DateTimeOffset StartTime { get; set; }

    public DateTimeOffset? EndTime { get; set; }

    /// <summary>Session duration in minutes (entered manually or derived from start/end time).</summary>
    public int DurationMinutes { get; set; }

    /// <summary>Rate of Perceived Exertion (1-10 scale).</summary>
    public int Rpe { get; set; }

    /// <summary>Classic Foster sRPE = RPE x Duration (session training load).</summary>
    public double? SRpe { get; set; }

    /// <summary>Extended tracker-based sRPE (requires heart rate data).</summary>
    public double? SRpeTracker { get; set; }

    /// <summary>Athlete's self-reported RPE (1-10) submitted after the session — ground truth for sRPE research.</summary>
    public int? AthleteReportedRpe { get; set; }

    /// <summary>When the athlete submitted their RPE rating.</summary>
    public DateTimeOffset? RpeReportedAt { get; set; }

    /// <summary>True until the athlete submits their post-session RPE rating.</summary>
    public bool RpeReportingPending { get; set; }

    public string? Notes { get; set; }

    /// <summary>Total distance in metres (GPS-tracked sessions).</summary>
    public double? DistanceMeters { get; set; }

    /// <summary>JSON-serialised array of GpsPoint objects recorded during live tracking.</summary>
    public string? RouteJson { get; set; }

    public HeartRateData? HeartRateData { get; set; }

    public TrainingLoadMetric? TrainingLoadMetric { get; set; }

    public void Complete()
    {
        Status = SessionStatus.Completed;
        EndTime ??= DateTimeOffset.UtcNow;
        RpeReportingPending = true;
        AddDomainEvent(new WorkoutSessionCompletedEvent(this));
    }

    public void ReportRpe(int rpe)
    {
        if (rpe < 1 || rpe > 10)
            throw new ArgumentOutOfRangeException(nameof(rpe), "RPE must be between 1 and 10.");

        AthleteReportedRpe = rpe;
        RpeReportedAt = DateTimeOffset.UtcNow;
        RpeReportingPending = false;
    }
}
