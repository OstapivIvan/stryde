using Stryde.Application.Common.Interfaces;

namespace Stryde.Application.WorkoutSessions.Commands.DeleteWorkoutSession;

public record DeleteWorkoutSessionCommand(int Id) : IRequest;

public class DeleteWorkoutSessionCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<DeleteWorkoutSessionCommand>
{
    public async Task Handle(DeleteWorkoutSessionCommand request, CancellationToken cancellationToken)
    {
        var session = await context.WorkoutSessions
            .FirstOrDefaultAsync(s => s.Id == request.Id && s.UserId == user.Id, cancellationToken);

        Guard.Against.NotFound(request.Id, session);

        context.WorkoutSessions.Remove(session);
        await context.SaveChangesAsync(cancellationToken);
    }
}
