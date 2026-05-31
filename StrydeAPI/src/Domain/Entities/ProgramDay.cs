using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

public class ProgramDay : BaseEntity
{
    public int WeekId { get; set; }

    public ProgramWeek? Week { get; set; }

    /// <summary>1-7 (Monday=1 … Sunday=7).</summary>
    public int DayNumber { get; set; }

    public bool IsRestDay { get; set; }

    public string? Notes { get; set; }

    public ICollection<ProgramTask> Tasks { get; init; } = [];
}
