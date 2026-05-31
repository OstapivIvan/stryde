using Stryde.Application.Common.Interfaces;

namespace Stryde.Application.Workouts.Commands.DeleteWorkout;

public record DeleteWorkoutCommand(int Id) : IRequest;

public class DeleteWorkoutCommandHandler(IApplicationDbContext context, IUser user) : IRequestHandler<DeleteWorkoutCommand>
{
    public async Task Handle(DeleteWorkoutCommand request, CancellationToken cancellationToken)
    {
        var workout = await context.Workouts
            .FirstOrDefaultAsync(w => w.Id == request.Id && w.UserId == user.Id, cancellationToken);

        Guard.Against.NotFound(request.Id, workout);

        context.Workouts.Remove(workout);
        await context.SaveChangesAsync(cancellationToken);
    }
}
