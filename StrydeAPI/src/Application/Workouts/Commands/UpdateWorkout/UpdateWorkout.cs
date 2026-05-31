using Stryde.Application.Common.Exceptions;
using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.Workouts.Commands.UpdateWorkout;

public record UpdateWorkoutCommand : IRequest
{
    public int Id { get; init; }
    public required string Name { get; init; }
    public string? Description { get; init; }
    public WorkoutType WorkoutType { get; init; }
    public DateOnly? PlannedDate { get; init; }
    public int? PlannedDurationMinutes { get; init; }
    public bool IsTemplate { get; init; }
}

public class UpdateWorkoutCommandHandler(IApplicationDbContext context, IUser user) : IRequestHandler<UpdateWorkoutCommand>
{
    public async Task Handle(UpdateWorkoutCommand request, CancellationToken cancellationToken)
    {
        var workout = await context.Workouts
            .FirstOrDefaultAsync(w => w.Id == request.Id && w.UserId == user.Id, cancellationToken);

        Guard.Against.NotFound(request.Id, workout);

        workout.Name = request.Name;
        workout.Description = request.Description;
        workout.WorkoutType = request.WorkoutType;
        workout.PlannedDate = request.PlannedDate;
        workout.PlannedDurationMinutes = request.PlannedDurationMinutes;
        workout.IsTemplate = request.IsTemplate;

        await context.SaveChangesAsync(cancellationToken);
    }
}
