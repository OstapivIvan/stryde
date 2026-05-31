using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

/// <summary>
/// GPS/activity track attached 1:1 to a WorkoutSession.
/// Stores aggregated stats for the session.
/// </summary>
public class WorkoutTrack : BaseAuditableEntity
{
    public int WorkoutSessionId { get; set; }
    public WorkoutSession WorkoutSession { get; set; } = null!;

    public ActivityKind ActivityKind { get; set; }
    public TrackingSource Source { get; set; }

    /// <summary>Accumulated distance computed via Haversine from accepted GPS fixes (metres).</summary>
    public double DistanceMeters { get; set; }

    public double? ElevationGainMeters { get; set; }
    public double? ElevationLossMeters { get; set; }

    /// <summary>Average pace in seconds per kilometre.</summary>
    public double? AvgPaceSecPerKm { get; set; }

    /// <summary>Maximum instantaneous speed reported by the device (m/s).</summary>
    public double? MaxSpeedMps { get; set; }

    /// <summary>Number of route-point samples accepted after filtering.</summary>
    public int SampleCount { get; set; }

    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset? FinishedAt { get; set; }

    public ICollection<RoutePoint> Points { get; set; } = new List<RoutePoint>();
}
