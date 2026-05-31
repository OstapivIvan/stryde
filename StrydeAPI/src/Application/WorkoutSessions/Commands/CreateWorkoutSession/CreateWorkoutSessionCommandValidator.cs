namespace Stryde.Application.WorkoutSessions.Commands.CreateWorkoutSession;

public class CreateWorkoutSessionCommandValidator : AbstractValidator<CreateWorkoutSessionCommand>
{
    public CreateWorkoutSessionCommandValidator()
    {
        RuleFor(v => v.WorkoutType).IsInEnum();

        RuleFor(v => v.StartTime)
            .NotEmpty()
            .LessThanOrEqualTo(DateTimeOffset.UtcNow.AddMinutes(5))
            .WithMessage("Start time cannot be in the future.");

        RuleFor(v => v.DurationMinutes)
            .GreaterThan(0)
            .LessThanOrEqualTo(1440);

        // 0 = not provided (HR-only session); 1–10 = valid RPE
        RuleFor(v => v.Rpe)
            .InclusiveBetween(0, 10)
            .WithMessage("RPE must be between 0 and 10 (0 = not provided).");

        RuleFor(v => v.Notes)
            .MaximumLength(2000);
    }
}
