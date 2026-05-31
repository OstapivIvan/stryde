using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.Workouts.Commands.CreateWorkout;

public record CreateWorkoutCommand : IRequest<int>
{
    public required string Name { get; init; }
    public string? Description { get; init; }
    public WorkoutType WorkoutType { get; init; }
    public DateOnly? PlannedDate { get; init; }
    public int? PlannedDurationMinutes { get; init; }
    public bool IsTemplate { get; init; }
}

public class CreateWorkoutCommandHandler(IApplicationDbContext context, IUser user) : IRequestHandler<CreateWorkoutCommand, int>
{
    public async Task<int> Handle(CreateWorkoutCommand request, CancellationToken cancellationToken)
    {
        var workout = new Workout
        {
            UserId = Guard.Against.NullOrEmpty(user.Id),
            Name = request.Name,
            Description = request.Description,
            WorkoutType = request.WorkoutType,
            PlannedDate = request.PlannedDate,
            PlannedDurationMinutes = request.PlannedDurationMinutes,
            IsTemplate = request.IsTemplate
        };

        context.Workouts.Add(workout);
        await context.SaveChangesAsync(cancellationToken);

        return workout.Id;
    }
}
