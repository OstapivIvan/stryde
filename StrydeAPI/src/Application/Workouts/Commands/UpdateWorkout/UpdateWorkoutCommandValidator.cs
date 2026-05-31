namespace Stryde.Application.Workouts.Commands.UpdateWorkout;

public class UpdateWorkoutCommandValidator : AbstractValidator<UpdateWorkoutCommand>
{
    public UpdateWorkoutCommandValidator()
    {
        RuleFor(v => v.Id).GreaterThan(0);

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
