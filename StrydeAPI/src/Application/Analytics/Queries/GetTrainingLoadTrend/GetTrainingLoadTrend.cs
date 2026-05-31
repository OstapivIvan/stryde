using Stryde.Application.Common.Interfaces;

namespace Stryde.Application.Analytics.Queries.GetTrainingLoadTrend;

public record GetTrainingLoadTrendQuery : IRequest<TrainingLoadTrendVm>
{
    public DateTimeOffset From { get; init; } = DateTimeOffset.UtcNow.AddDays(-28);
    public DateTimeOffset To { get; init; } = DateTimeOffset.UtcNow;
}

public class GetTrainingLoadTrendQueryHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<GetTrainingLoadTrendQuery, TrainingLoadTrendVm>
{
    public async Task<TrainingLoadTrendVm> Handle(GetTrainingLoadTrendQuery request, CancellationToken cancellationToken)
    {
        var historyFrom = request.From.AddDays(-27);

        var sessions = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id
                && s.Status == Domain.Enums.SessionStatus.Completed
                && s.StartTime >= historyFrom
                && s.StartTime <= request.To)
            .OrderBy(s => s.StartTime)
            .Select(s => new
            {
                s.StartTime,
                s.DurationMinutes,
                s.Rpe,
                s.SRpe,
                s.SRpeTracker,
                s.WorkoutType,
                EdwardsTrImp = s.TrainingLoadMetric != null ? s.TrainingLoadMetric.EdwardsTrImp : (double?)null,
                LucyTrImp = s.TrainingLoadMetric != null ? s.TrainingLoadMetric.LucyTrImp : (double?)null,
                RelativeEffort = s.TrainingLoadMetric != null ? s.TrainingLoadMetric.RelativeEffort : (double?)null,
            })
            .ToListAsync(cancellationToken);

        // Group by calendar date — each DailyLoadPoint sums all methods for that day
        // Foster when RPE was logged, Tracker as fallback for HR-only sessions
        static double EffectiveSRpe(double? sRpe, double? sRpeTracker) =>
            (sRpe ?? 0.0) > 0 ? (sRpe ?? 0.0) : (sRpeTracker ?? 0.0);

        var dailyLoads = sessions
            .GroupBy(s => s.StartTime.Date)
            .Select(g => new DailyLoadPoint
            {
                Date = DateOnly.FromDateTime(g.Key),
                TotalSRpe = g.Sum(s => EffectiveSRpe(s.SRpe, s.SRpeTracker)),
                TotalSRpeTracker = g.Sum(s => s.SRpeTracker ?? 0),
                TotalEdwardsTrImp = g.Sum(s => s.EdwardsTrImp ?? 0),
                TotalLucyTrImp = g.Sum(s => s.LucyTrImp ?? 0),
                TotalRelativeEffort = g.Sum(s => s.RelativeEffort ?? 0),
                SessionCount = g.Count(),
                TotalDurationMinutes = g.Sum(s => s.DurationMinutes),
                AverageRpe = g.Average(s => s.Rpe),
            })
            .OrderBy(d => d.Date)
            .ToList();

        // Build the display date range (request.From → request.To)
        var allDates = Enumerable
            .Range(0, (int)(request.To - request.From).TotalDays + 1)
            .Select(offset => DateOnly.FromDateTime(request.From.DateTime.AddDays(offset)))
            .ToList();

        // Dictionary includes pre-range history — used for accurate rolling windows
        var loadByDate = dailyLoads.ToDictionary(d => d.Date);

        // Sum a method's daily total over [end-days+1 … end] using full history
        static double RollingSum(
            Dictionary<DateOnly, DailyLoadPoint> byDate,
            DateOnly end, int days,
            Func<DailyLoadPoint, double> selector)
        {
            var total = 0.0;
            for (var i = 0; i < days; i++)
            {
                var d = end.AddDays(-i);
                if (byDate.TryGetValue(d, out var dp)) total += selector(dp);
            }
            return total;
        }

        var trendPoints = allDates.Select(date =>
        {
            var point = loadByDate.GetValueOrDefault(date, new DailyLoadPoint { Date = date });

            // ── Foster ATL / CTL / TSB (normalised to TSS scale, NormFactor=6) ──
            const double NormFactor = 6.0;
            var fosterAtl = RollingSum(loadByDate, date, 7, p => p.TotalSRpe) / 7.0 / NormFactor;
            var fosterCtl = RollingSum(loadByDate, date, 28, p => p.TotalSRpe) / 28.0 / NormFactor;
            point.AcuteTrainingLoad = Math.Round(fosterAtl, 1);
            point.ChronicTrainingLoad = Math.Round(fosterCtl, 1);
            point.TrainingStressBalance = Math.Round(fosterCtl - fosterAtl, 1);

            // ── Tracker ATL / CTL / TSB 
            var trackerAtl = RollingSum(loadByDate, date, 7, p => p.TotalSRpeTracker) / 7.0 / NormFactor;
            var trackerCtl = RollingSum(loadByDate, date, 28, p => p.TotalSRpeTracker) / 28.0 / NormFactor;
            point.AcuteTrainingLoadTracker = Math.Round(trackerAtl, 1);
            point.ChronicTrainingLoadTracker = Math.Round(trackerCtl, 1);
            point.TrainingStressBalanceTracker = Math.Round(trackerCtl - trackerAtl, 1);

            return point;
        }).ToList();

        // Period totals only for the requested display range (not the extra history)
        var rangeSessions = sessions.Where(s => s.StartTime >= request.From).ToList();

        return new TrainingLoadTrendVm
        {
            From = request.From,
            To = request.To,
            TotalSessions = rangeSessions.Count,
            TotalSRpe = rangeSessions.Sum(s => EffectiveSRpe(s.SRpe, s.SRpeTracker)),
            TotalSRpeTracker = rangeSessions.Sum(s => s.SRpeTracker ?? 0),
            TotalEdwardsTrImp = rangeSessions.Sum(s => s.EdwardsTrImp ?? 0),
            TotalLucyTrImp = rangeSessions.Sum(s => s.LucyTrImp ?? 0),
            TotalRelativeEffort = rangeSessions.Sum(s => s.RelativeEffort ?? 0),
            AverageRpe = rangeSessions.Count(s => s.Rpe > 0) > 0
                                    ? rangeSessions.Where(s => s.Rpe > 0).Average(s => s.Rpe)
                                    : 0,
            DailyLoads = trendPoints,
        };
    }
}
