using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

public class UserProfile : BaseAuditableEntity
{
    public required string UserId { get; set; }

    public int RestingHeartRate { get; set; }

    public int MaxHeartRate { get; set; }

    /// <summary>Weight in kilograms.</summary>
    public double? WeightKg { get; set; }

    /// <summary>Height in centimeters.</summary>
    public double? HeightCm { get; set; }

    public DateOnly? DateOfBirth { get; set; }

    public string? ExternalGarminUserId { get; set; }

    public string? ExternalGarminAccessToken { get; set; }

    public string? ExternalGarminRefreshToken { get; set; }

    public ICollection<Workout> Workouts { get; init; } = [];

    public ICollection<WorkoutSession> WorkoutSessions { get; init; } = [];

    public ICollection<TrainingLoadMetric> TrainingLoadMetrics { get; init; } = [];
}
