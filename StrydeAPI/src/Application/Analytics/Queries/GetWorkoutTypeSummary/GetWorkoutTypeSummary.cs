using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Enums;

namespace Stryde.Application.Analytics.Queries.GetWorkoutTypeSummary;

public record GetWorkoutTypeSummaryQuery : IRequest<List<WorkoutTypeSummaryDto>>
{
    public DateTimeOffset From { get; init; } = DateTimeOffset.UtcNow.AddDays(-30);
    public DateTimeOffset To { get; init; } = DateTimeOffset.UtcNow;
}

public class GetWorkoutTypeSummaryQueryHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<GetWorkoutTypeSummaryQuery, List<WorkoutTypeSummaryDto>>
{
    public async Task<List<WorkoutTypeSummaryDto>> Handle(
        GetWorkoutTypeSummaryQuery request,
        CancellationToken cancellationToken)
    {

        var raw = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id
                     && s.Status == SessionStatus.Completed
                     && s.StartTime >= request.From
                     && s.StartTime <= request.To)
            .GroupBy(s => s.WorkoutType)
            .Select(g => new
            {
                WorkoutType = g.Key,
                SessionCount = g.Count(),
                TotalDurationMinutes = g.Sum(s => s.DurationMinutes),
                AvgDurationMinutes = g.Average(s => s.DurationMinutes),
                AverageRpe = g.Average(s => s.Rpe),
                TotalSRpe = g.Sum(s => s.SRpe ?? 0)
            })
            .OrderByDescending(g => g.TotalSRpe)
            .ToListAsync(cancellationToken);

        return raw.Select(g => new WorkoutTypeSummaryDto
        {
            WorkoutType = g.WorkoutType,
            WorkoutTypeName = g.WorkoutType.ToString(),
            SessionCount = g.SessionCount,
            TotalDurationMinutes = g.TotalDurationMinutes,
            AverageDurationMinutes = (int)Math.Round(g.AvgDurationMinutes),
            AverageRpe = Math.Round(g.AverageRpe, 1),
            TotalSRpe = Math.Round(g.TotalSRpe, 0)
        }).ToList();
    }
}
