using Stryde.Application.Common.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Application.Analytics.Queries.GetSrpeFeedback;

public record GetSrpeFeedbackQuery(string AthleteUserId) : IRequest<SrpeFeedbackVm>;

public class GetSrpeFeedbackQueryHandler(IApplicationDbContext context)
    : IRequestHandler<GetSrpeFeedbackQuery, SrpeFeedbackVm>
{
    private const double GapThreshold = 2.0;  // difference > 2 points triggers alert

    public async Task<SrpeFeedbackVm> Handle(
        GetSrpeFeedbackQuery request,
        CancellationToken cancellationToken)
    {
        var sessions = await context.WorkoutSessions
            .Where(s => s.UserId == request.AthleteUserId && s.AthleteReportedRpe.HasValue)
            .Include(s => s.TrainingLoadMetric)
            .OrderByDescending(s => s.StartTime)
            .Take(60)
            .Select(s => new
            {
                s.Id,
                s.StartTime,
                s.AthleteReportedRpe,
                s.Rpe,
                s.DurationMinutes,
                s.WorkoutType,
                Metric = s.TrainingLoadMetric
            })
            .ToListAsync(cancellationToken);

        if (sessions.Count == 0)
            return new SrpeFeedbackVm { AthleteUserId = request.AthleteUserId, SessionsAnalysed = 0 };

        // Build per-session feedback rows
        var rows = sessions.Select(s =>
        {
            var actual = (double)s.AthleteReportedRpe!.Value;
            var inputRpe = (double)s.Rpe;
            var gap = actual - inputRpe;

            // Tracker sRPE normalised to RPE scale
            double? trackerRpeEst = s.Metric?.RpeEstimate;

            return new SrpeFeedbackRow
            {
                SessionId       = s.Id,
                Date            = s.StartTime,
                WorkoutType     = s.WorkoutType.ToString(),
                InputRpe        = s.Rpe,
                AthleteRpe      = s.AthleteReportedRpe!.Value,
                RpeGap          = Math.Round(gap, 1),
                TrackerRpeEst   = trackerRpeEst.HasValue ? Math.Round(trackerRpeEst.Value, 1) : null,
                TrackerGap      = trackerRpeEst.HasValue ? Math.Round(actual - trackerRpeEst.Value, 1) : null,
                Alert           = Math.Abs(gap) > GapThreshold
            };
        }).ToList();

        // Weekly trend — average gap per week
        var weeklyTrend = rows
            .GroupBy(r => new { Year = r.Date.Year, Week = GetIso8601Week(r.Date.DateTime) })
            .OrderBy(g => g.Key.Year).ThenBy(g => g.Key.Week)
            .Select(g => new SrpeWeeklyTrend
            {
                WeekLabel    = $"W{g.Key.Week}/{g.Key.Year}",
                SessionCount = g.Count(),
                AvgInputRpe  = Math.Round(g.Average(r => r.InputRpe), 1),
                AvgActualRpe = Math.Round(g.Average(r => r.AthleteRpe), 1),
                AvgGap       = Math.Round(g.Average(r => r.RpeGap), 2),
                AlertCount   = g.Count(r => r.Alert)
            }).ToList();

        // Systematic bias detection
        var avgGap = rows.Average(r => r.RpeGap);
        var bias = avgGap switch
        {
            > 1.5  => "Athlete consistently underestimates load. Actual RPE is significantly higher than input. Consider reducing training volume.",
            < -1.5 => "Athlete consistently overestimates load. Actual RPE is lower than input. There may be room to increase intensity.",
            _      => "No significant systematic bias detected. sRPE estimates are well-calibrated."
        };

        return new SrpeFeedbackVm
        {
            AthleteUserId    = request.AthleteUserId,
            SessionsAnalysed = sessions.Count,
            AverageRpeGap    = Math.Round(avgGap, 2),
            SystematicBias   = bias,
            WeeklyTrend      = weeklyTrend,
            RecentSessions   = rows.Take(20).ToList()
        };
    }

    private static int GetIso8601Week(DateTime date)
    {
        var cal = System.Globalization.CultureInfo.InvariantCulture.Calendar;
        return cal.GetWeekOfYear(date,
            System.Globalization.CalendarWeekRule.FirstFourDayWeek,
            DayOfWeek.Monday);
    }
}
