namespace Stryde.Application.Workouts.Commands.CreateWorkout;

public class CreateWorkoutCommandValidator : AbstractValidator<CreateWorkoutCommand>
{
    public CreateWorkoutCommandValidator()
    {
        RuleFor(v => v.Name)
            .MaximumLength(200)
            .NotEmpty();

        RuleFor(v => v.WorkoutType)
            .IsInEnum();

        RuleFor(v => v.PlannedDurationMinutes)
            .GreaterThan(0)
            .When(v => v.PlannedDurationMinutes.HasValue);
    }
}
