using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

public class SuggestionItem : BaseEntity
{
    public int SuggestionId { get; set; }

    public AutoScaleSuggestion? Suggestion { get; set; }

    public int TaskId { get; set; }

    public ProgramTask? Task { get; set; }

    public ScaleParameter Parameter { get; set; }

    public double CurrentValue { get; set; }

    public double SuggestedValue { get; set; }

    public required string Reason { get; set; }
}
