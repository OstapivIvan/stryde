using Stryde.Domain.Enums;

namespace Stryde.Application.WorkoutSessions.Commands.UpdateWorkoutSession;

public class UpdateWorkoutSessionCommandValidator : AbstractValidator<UpdateWorkoutSessionCommand>
{
    public UpdateWorkoutSessionCommandValidator()
    {
        RuleFor(v => v.Id).GreaterThan(0);
        RuleFor(v => v.WorkoutType).IsInEnum();
        RuleFor(v => v.DurationMinutes).GreaterThan(0).LessThanOrEqualTo(1440);
        // 0 = not provided (HR-only session); 1–10 = valid RPE
        RuleFor(v => v.Rpe).InclusiveBetween(0, 10).WithMessage("RPE must be between 0 and 10 (0 = not provided).");
        RuleFor(v => v.Notes).MaximumLength(2000);
        RuleFor(v => v.Status).IsInEnum();
    }
}
