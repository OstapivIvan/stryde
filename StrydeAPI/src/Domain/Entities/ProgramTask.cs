using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

public class ProgramTask : BaseEntity
{
    public int DayId { get; set; }

    public ProgramDay? Day { get; set; }

    public int OrderIndex { get; set; }

    public TaskType TaskType { get; set; }

    public string? Notes { get; set; }

    public int? TargetDurationMinutes { get; set; }

    public double? TargetDistanceKm { get; set; }

    public int? TargetRpe { get; set; }

    public string? ExerciseName { get; set; }

    public int? Sets { get; set; }

    public int? Reps { get; set; }

    /// <summary>Absolute target weight in kg.</summary>
    public double? TargetWeightKg { get; set; }

    public int? RestSeconds { get; set; }

    public int? TargetStrengthRpe { get; set; }
}
