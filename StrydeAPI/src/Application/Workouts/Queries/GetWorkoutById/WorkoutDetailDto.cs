using Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessions;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.Workouts.Queries.GetWorkoutById;

public class WorkoutDetailDto : IMapFrom<Workout>
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public WorkoutType WorkoutType { get; set; }
    public string WorkoutTypeName => WorkoutType.ToString();
    public DateOnly? PlannedDate { get; set; }
    public int? PlannedDurationMinutes { get; set; }
    public bool IsTemplate { get; set; }
    public List<WorkoutSessionSummaryDto> Sessions { get; set; } = [];
    public DateTimeOffset Created { get; set; }
    public DateTimeOffset LastModified { get; set; }
}
