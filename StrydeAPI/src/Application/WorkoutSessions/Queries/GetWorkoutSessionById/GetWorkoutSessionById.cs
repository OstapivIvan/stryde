using Stryde.Application.Common.Interfaces;
using Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessions;

namespace Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessionById;

public record GetWorkoutSessionByIdQuery(int Id) : IRequest<WorkoutSessionDetailDto>;

public class GetWorkoutSessionByIdQueryHandler(IApplicationDbContext context, IUser user, IMapper mapper)
    : IRequestHandler<GetWorkoutSessionByIdQuery, WorkoutSessionDetailDto>
{
    public async Task<WorkoutSessionDetailDto> Handle(GetWorkoutSessionByIdQuery request, CancellationToken cancellationToken)
    {
        var session = await context.WorkoutSessions
            .Include(s => s.HeartRateData)
            .Include(s => s.TrainingLoadMetric)
            .Where(s => s.Id == request.Id && s.UserId == user.Id)
            .ProjectTo<WorkoutSessionDetailDto>(mapper.ConfigurationProvider)
            .FirstOrDefaultAsync(cancellationToken);

        Guard.Against.NotFound(request.Id, session);

        // PersonalSrpe is already mapped from TrainingLoadMetric (Ridge model output).
        // PrimarySrpe is the best available load estimate for this session.
        session.PrimarySrpe = session.PersonalSrpe ?? session.SRpeTracker ?? session.SRpe;

        return session;
    }
}
