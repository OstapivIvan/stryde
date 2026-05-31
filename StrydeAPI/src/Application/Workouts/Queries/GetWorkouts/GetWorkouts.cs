using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Enums;

namespace Stryde.Application.Workouts.Queries.GetWorkouts;

public record GetWorkoutsQuery : IRequest<List<WorkoutDto>>
{
    public WorkoutType? WorkoutType { get; init; }
    public bool? IsTemplate { get; init; }
    public DateOnly? FromDate { get; init; }
    public DateOnly? ToDate { get; init; }
}

public class GetWorkoutsQueryHandler(IApplicationDbContext context, IUser user, IMapper mapper)
    : IRequestHandler<GetWorkoutsQuery, List<WorkoutDto>>
{
    public async Task<List<WorkoutDto>> Handle(GetWorkoutsQuery request, CancellationToken cancellationToken)
    {
        return await context.Workouts
            .Where(w => w.UserId == user.Id)
            .Where(w => !request.WorkoutType.HasValue || w.WorkoutType == request.WorkoutType.Value)
            .Where(w => !request.IsTemplate.HasValue || w.IsTemplate == request.IsTemplate.Value)
            .Where(w => !request.FromDate.HasValue || w.PlannedDate >= request.FromDate.Value)
            .Where(w => !request.ToDate.HasValue || w.PlannedDate <= request.ToDate.Value)
            .OrderByDescending(w => w.PlannedDate)
            .ProjectTo<WorkoutDto>(mapper.ConfigurationProvider)
            .ToListAsync(cancellationToken);
    }
}
