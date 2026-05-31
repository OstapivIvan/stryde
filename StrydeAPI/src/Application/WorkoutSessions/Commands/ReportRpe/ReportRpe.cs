using Stryde.Application.Common.Interfaces;

namespace Stryde.Application.WorkoutSessions.Commands.ReportRpe;

public record ReportRpeCommand(int SessionId, int Rpe) : IRequest;

public class ReportRpeCommandHandler(
    IApplicationDbContext context,
    IUser user)
    : IRequestHandler<ReportRpeCommand>
{
    public async Task Handle(ReportRpeCommand request, CancellationToken cancellationToken)
    {
        var session = await context.WorkoutSessions
            .FirstOrDefaultAsync(
                s => s.Id == request.SessionId && s.UserId == user.Id,
                cancellationToken);

        Guard.Against.NotFound(request.SessionId, session);

        session.ReportRpe(request.Rpe);

        await context.SaveChangesAsync(cancellationToken);
    }
}
