using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

public class TrainingProgram : BaseAuditableEntity
{
    public required string UserId { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    public string? Goal { get; set; }

    public int DurationWeeks { get; set; }

    /// <summary>Set when a coach creates this program for a specific athlete.</summary>
    public string? AssignedByCoachId { get; set; }

    /// <summary>The athlete this program was created for (null = public/own program).</summary>
    public string? AssignedToAthleteId { get; set; }

    public ICollection<ProgramWeek> Weeks { get; init; } = [];

    public ICollection<ProgramEnrollment> Enrollments { get; init; } = [];
}
