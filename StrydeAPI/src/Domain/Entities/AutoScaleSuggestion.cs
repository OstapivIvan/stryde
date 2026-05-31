using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

public class AutoScaleSuggestion : BaseAuditableEntity
{
    public int EnrollmentId { get; set; }

    public ProgramEnrollment? Enrollment { get; set; }

    public ScaleTrigger Trigger { get; set; }

    public SuggestionStatus Status { get; set; } = SuggestionStatus.Pending;

    public ICollection<SuggestionItem> Items { get; init; } = [];
}
