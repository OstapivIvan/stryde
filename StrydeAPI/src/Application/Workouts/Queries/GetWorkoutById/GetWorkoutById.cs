using Stryde.Application.Common.Interfaces;

namespace Stryde.Application.Workouts.Queries.GetWorkoutById;

public record GetWorkoutByIdQuery(int Id) : IRequest<WorkoutDetailDto>;

public class GetWorkoutByIdQueryHandler(IApplicationDbContext context, IUser user, IMapper mapper)
    : IRequestHandler<GetWorkoutByIdQuery, WorkoutDetailDto>
{
    public async Task<WorkoutDetailDto> Handle(GetWorkoutByIdQuery request, CancellationToken cancellationToken)
    {
        var workout = await context.Workouts
            .Include(w => w.Sessions)
            .Where(w => w.Id == request.Id && w.UserId == user.Id)
            .ProjectTo<WorkoutDetailDto>(mapper.ConfigurationProvider)
            .FirstOrDefaultAsync(cancellationToken);

        Guard.Against.NotFound(request.Id, workout);

        return workout;
    }
}
