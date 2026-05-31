using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

public class ProgramEnrollment : BaseAuditableEntity
{
    public required string UserId { get; set; }

    public int ProgramId { get; set; }

    public TrainingProgram? Program { get; set; }

    public DateOnly StartDate { get; set; }

    public int CurrentWeek { get; set; } = 1;

    public int CurrentDay { get; set; } = 1;

    public EnrollmentStatus Status { get; set; } = EnrollmentStatus.Active;

    /// <summary>When true the system may generate AutoScaleSuggestions after each session.</summary>
    public bool AutoScaleEnabled { get; set; }

    public ICollection<AutoScaleSuggestion> Suggestions { get; init; } = [];
}
