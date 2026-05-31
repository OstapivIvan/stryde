using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

public class ProgramWeek : BaseEntity
{
    public int ProgramId { get; set; }

    public TrainingProgram? Program { get; set; }

    /// <summary>1-based week number within the program.</summary>
    public int WeekNumber { get; set; }

    public string? Notes { get; set; }

    public ICollection<ProgramDay> Days { get; init; } = [];
}
