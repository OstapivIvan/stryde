using Stryde.Domain.Enums;

namespace Stryde.Application.Analytics.Queries.GetWorkoutTypeSummary;

public class WorkoutTypeSummaryDto
{
    public WorkoutType WorkoutType { get; set; }
    public string WorkoutTypeName { get; set; } = string.Empty;
    public int SessionCount { get; set; }
    public int TotalDurationMinutes { get; set; }
    public int AverageDurationMinutes { get; set; }
    public double AverageRpe { get; set; }
    public double TotalSRpe { get; set; }
}
