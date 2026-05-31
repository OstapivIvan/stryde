using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Enums;

namespace Stryde.Application.WorkoutSessions.Commands.UpdateWorkoutSession;

public record UpdateWorkoutSessionCommand : IRequest
{
    public int Id { get; init; }
    public string? SessionName { get; init; }
    public WorkoutType WorkoutType { get; init; }
    public DateTimeOffset StartTime { get; init; }
    public int DurationMinutes { get; init; }
    public int Rpe { get; init; }
    public string? Notes { get; init; }
    public SessionStatus Status { get; init; }
}

public class UpdateWorkoutSessionCommandHandler(
    IApplicationDbContext context,
    IUser user,
    ISrpeCalculationService srpeService)
    : IRequestHandler<UpdateWorkoutSessionCommand>
{
    public async Task Handle(UpdateWorkoutSessionCommand request, CancellationToken cancellationToken)
    {
        var session = await context.WorkoutSessions
            .FirstOrDefaultAsync(s => s.Id == request.Id && s.UserId == user.Id, cancellationToken);

        Guard.Against.NotFound(request.Id, session);

        session.SessionName = request.SessionName;
        session.WorkoutType = request.WorkoutType;
        session.StartTime = request.StartTime;
        session.DurationMinutes = request.DurationMinutes;
        session.Rpe = request.Rpe;
        session.Notes = request.Notes;
        session.Status = request.Status;
        session.SRpe = request.Rpe > 0
            ? srpeService.CalculateFosterSRpe(request.Rpe, request.DurationMinutes)
            : 0;

        // Sync AthleteReportedRpe with the edited RPE value
        if (request.Rpe > 0)
        {
            session.AthleteReportedRpe = request.Rpe;
            session.RpeReportedAt = DateTimeOffset.UtcNow;
            session.RpeReportingPending = false;
        }
        else
        {
            session.AthleteReportedRpe = null;
            session.RpeReportedAt = null;
            session.RpeReportingPending = true;
        }

        // Keep TrainingLoadMetric.SRpe in sync when RPE changes
        var metric = await context.TrainingLoadMetrics
            .FirstOrDefaultAsync(m => m.WorkoutSessionId == request.Id, cancellationToken);
        if (metric != null)
        {
            metric.SRpe = session.SRpe ?? 0;
        }

        await context.SaveChangesAsync(cancellationToken);
    }
}
