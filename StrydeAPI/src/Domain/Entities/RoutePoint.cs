using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

/// <summary>
/// Single GPS sample captured during a live workout.
/// Coordinates stored as WGS-84 decimal degrees (no PostGIS required).
/// </summary>
public class RoutePoint : BaseEntity
{
    public int WorkoutTrackId { get; set; }
    public WorkoutTrack WorkoutTrack { get; set; } = null!;

    public double Latitude  { get; set; }
    public double Longitude { get; set; }

    public DateTimeOffset CapturedAt { get; set; }

    public double? ElevationMeters { get; set; }

    /// <summary>Horizontal GPS accuracy in metres (used for filtering).</summary>
    public double? AccuracyMeters { get; set; }

    /// <summary>Instantaneous speed reported by the device (m/s).</summary>
    public double? SpeedMps { get; set; }

    /// <summary>Heart-rate sample co-located with this fix (optional BLE strap).</summary>
    public int? HeartRateBpm { get; set; }

    /// <summary>Monotonically increasing counter within a batch; breaks CapturedAt ties.</summary>
    public short SequenceNo { get; set; }
}
