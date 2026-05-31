using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

public class Workout : BaseAuditableEntity
{
    public required string UserId { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    public WorkoutType WorkoutType { get; set; }

    public DateOnly? PlannedDate { get; set; }

    public int? PlannedDurationMinutes { get; set; }

    public bool IsTemplate { get; set; }

    public ICollection<WorkoutSession> Sessions { get; init; } = [];
}
