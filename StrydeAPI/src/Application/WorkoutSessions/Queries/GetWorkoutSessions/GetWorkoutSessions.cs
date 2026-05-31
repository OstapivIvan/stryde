using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Enums;

namespace Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessions;

public record GetWorkoutSessionsQuery : IRequest<List<WorkoutSessionDto>>
{
    public WorkoutType? WorkoutType { get; init; }
    public SessionStatus? Status { get; init; }
    public DateTimeOffset? FromDate { get; init; }
    public DateTimeOffset? ToDate { get; init; }
    public int? WorkoutId { get; init; }
}

public class GetWorkoutSessionsQueryHandler(IApplicationDbContext context, IUser user, IMapper mapper)
    : IRequestHandler<GetWorkoutSessionsQuery, List<WorkoutSessionDto>>
{
    public async Task<List<WorkoutSessionDto>> Handle(GetWorkoutSessionsQuery request, CancellationToken cancellationToken)
    {
        var sessions = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id)
            .Where(s => !request.WorkoutType.HasValue || s.WorkoutType == request.WorkoutType.Value)
            .Where(s => !request.Status.HasValue || s.Status == request.Status.Value)
            .Where(s => !request.FromDate.HasValue || s.StartTime >= request.FromDate.Value)
            .Where(s => !request.ToDate.HasValue || s.StartTime <= request.ToDate.Value)
            .Where(s => !request.WorkoutId.HasValue || s.WorkoutId == request.WorkoutId.Value)
            .OrderByDescending(s => s.StartTime)
            .ProjectTo<WorkoutSessionDto>(mapper.ConfigurationProvider)
            .ToListAsync(cancellationToken);

        // PersonalSrpe comes from TrainingLoadMetric (Ridge model, stored at HR-recording time).
        // PrimarySrpe is the best available load estimate: PersonalSrpe → SRpeTracker → SRpe.
        foreach (var s in sessions)
            s.PrimarySrpe = s.PersonalSrpe ?? s.SRpeTracker ?? s.SRpe;

        return sessions;
    }
}
