using FluentValidation;

namespace Stryde.Application.WorkoutSessions.Commands.ReportRpe;

public class ReportRpeCommandValidator : AbstractValidator<ReportRpeCommand>
{
    public ReportRpeCommandValidator()
    {
        RuleFor(x => x.Rpe).InclusiveBetween(1, 10)
            .WithMessage("RPE must be between 1 and 10.");
    }
}
