using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.WorkoutSessions.Commands.CreateWorkoutSession;

public record CreateWorkoutSessionCommand : IRequest<int>
{
    public int? WorkoutId { get; init; }
    public string? SessionName { get; init; }
    public WorkoutType WorkoutType { get; init; }
    public DateTimeOffset StartTime { get; init; }
    public int DurationMinutes { get; init; }
    public int Rpe { get; init; }
    public string? Notes { get; init; }
    public double? DistanceMeters { get; init; }
    public string? RouteJson { get; init; }
}

public class CreateWorkoutSessionCommandHandler(
    IApplicationDbContext context,
    IUser user,
    ISrpeCalculationService srpeService)
    : IRequestHandler<CreateWorkoutSessionCommand, int>
{
    public async Task<int> Handle(CreateWorkoutSessionCommand request, CancellationToken cancellationToken)
    {
        var session = new WorkoutSession
        {
            UserId = Guard.Against.NullOrEmpty(user.Id),
            WorkoutId = request.WorkoutId,
            SessionName = request.SessionName,
            WorkoutType = request.WorkoutType,
            StartTime = request.StartTime,
            DurationMinutes = request.DurationMinutes,
            Rpe = request.Rpe,
            Notes = request.Notes,
            DistanceMeters = request.DistanceMeters,
            RouteJson = request.RouteJson,
            Status = SessionStatus.Completed,
            EndTime = request.StartTime.AddMinutes(request.DurationMinutes),
            // RPE=0 means not provided (HR-only session) — Foster sRPE requires RPE
            SRpe = request.Rpe > 0
                ? srpeService.CalculateFosterSRpe(request.Rpe, request.DurationMinutes)
                : 0
        };

        context.WorkoutSessions.Add(session);
        await context.SaveChangesAsync(cancellationToken);

        return session.Id;
    }
}
