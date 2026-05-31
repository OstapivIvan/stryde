using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

public class HeartRateData : BaseAuditableEntity
{
    public int WorkoutSessionId { get; set; }

    public WorkoutSession? WorkoutSession { get; set; }

    public required string UserId { get; set; }

    /// <summary>Average heart rate during session (bpm).</summary>
    public double AverageHeartRate { get; set; }

    /// <summary>Maximum heart rate during session (bpm).</summary>
    public double PeakHeartRate { get; set; }

    /// <summary>Minimum heart rate during session (bpm).</summary>
    public double MinHeartRate { get; set; }

    /// <summary>Time (in minutes) spent above 85% of HRmax.</summary>
    public double TimeAbove85PercentHRmaxMinutes { get; set; }

    /// <summary>Time (in minutes) in each HR zone (Z1-Z5), serialized as JSON.</summary>
    public string? HeartRateZonesJson { get; set; }

    public DataSource Source { get; set; } = DataSource.Manual;

    /// <summary>Raw JSON payload received from external tracker API.</summary>
    public string? RawDataJson { get; set; }

    public DateTimeOffset RecordedAt { get; set; } = DateTimeOffset.UtcNow;
}
