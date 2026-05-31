using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Application.Athletes.Queries.GetAthleteLoad;

/// <summary>
/// Returns a refined ML training load prediction for the athlete's most recent
/// completed session, plus the ATL/CTL/TSB training load trend for the window.
/// Falls back to the last calculated TrainingLoadMetric values when the ML
/// service is unavailable.
/// </summary>
public record GetAthleteLoadQuery(string UserId) : IRequest<AthleteLoadVm>;

public class GetAthleteLoadQueryHandler(
    IApplicationDbContext db,
    IMlIntelligenceService ml) : IRequestHandler<GetAthleteLoadQuery, AthleteLoadVm>
{
    public async Task<AthleteLoadVm> Handle(
        GetAthleteLoadQuery request,
        CancellationToken cancellationToken)
    {
        var userId = request.UserId;
        var now = DateTimeOffset.UtcNow;
        var since28d = now.AddDays(-28);

        //  Pull recent sessions + load metrics 
        // Load 27 extra days of history so CTL at window-start reflects a full 28-day window.
        var sessions = await db.WorkoutSessions
            .Include(s => s.HeartRateData)
            .Where(s => s.UserId == userId
                && s.Status == Domain.Enums.SessionStatus.Completed
                && s.StartTime >= now.AddDays(-55))
            .OrderByDescending(s => s.StartTime)
            .ToListAsync(cancellationToken);

        //  Rolling ATL / CTL / TSB (same formula as GetTrainingLoadTrendQuery) 
        // Uses Foster sRPE for all sessions so values match the Dashboard widget.
        const double NormFactor = 6.0;
        var today = DateOnly.FromDateTime(now.UtcDateTime);

        // Foster when RPE was logged, Tracker as fallback for HR-only sessions
        static double EffectiveSRpe(Domain.Entities.WorkoutSession s) =>
            (s.SRpe ?? 0.0) > 0 ? (s.SRpe ?? 0.0) : (s.SRpeTracker ?? 0.0);

        var srpeByDate = sessions
            .GroupBy(s => DateOnly.FromDateTime(s.StartTime.UtcDateTime))
            .ToDictionary(g => g.Key, g => g.Sum(s => EffectiveSRpe(s)));

        static double RollingAvg(Dictionary<DateOnly, double> byDate, DateOnly end, int days)
        {
            var total = 0.0;
            for (var i = 0; i < days; i++)
            {
                var d = end.AddDays(-i);
                if (byDate.TryGetValue(d, out var v)) total += v;
            }
            return total / days / NormFactor;
        }

        var atl = RollingAvg(srpeByDate, today, 7);
        var ctl = RollingAvg(srpeByDate, today, 28);
        var tsb = ctl - atl;

        //  ML load prediction for the most recent session 
        MlLoadPrediction? mlLoad = null;
        var latestSession = sessions.FirstOrDefault();
        if (latestSession is not null)
        {
            var profile = await db.UserProfiles
                .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

            mlLoad = await ml.PredictLoadAsync(new MlLoadRequest(
                UserId: userId,
                SessionId: latestSession.Id,
                DurationMinutes: latestSession.DurationMinutes,
                Rpe: latestSession.Rpe,
                WorkoutType: (int)latestSession.WorkoutType,
                AvgHeartRate: latestSession.HeartRateData?.AverageHeartRate,
                PeakHeartRate: latestSession.HeartRateData?.PeakHeartRate,
                TimeAbove85PctHrMaxMinutes: latestSession.HeartRateData?.TimeAbove85PercentHRmaxMinutes,
                RestingHeartRate: profile?.RestingHeartRate,
                MaxHeartRate: profile?.MaxHeartRate,
                DistanceMeters: latestSession.DistanceMeters,
                ElevationGainMeters: null,
                PaceVariabilityCoef: null,
                Atl7d: atl,
                Ctl28d: ctl,
                SessionsLast7d: sessions.Count(s => s.StartTime >= now.AddDays(-7))
            ), cancellationToken);
        }

        // ── 28-day daily load summary with rolling ATL/CTL/TSB ───────────────
        var displayDates = Enumerable
            .Range(0, 28)
            .Select(i => today.AddDays(-27 + i))
            .ToList();

        var sessionsByDate = sessions
            .GroupBy(s => DateOnly.FromDateTime(s.StartTime.UtcDateTime))
            .ToDictionary(g => g.Key, g => g.ToList());

        var dailySummary = displayDates.Select(date =>
        {
            var daySessions = sessionsByDate.GetValueOrDefault(date) ?? [];
            var rpeSessions = daySessions.Where(s => s.Rpe > 0).ToList();
            return new DailyLoadSummaryDto(
                Date: date,
                TotalSRpe: daySessions.Sum(s => EffectiveSRpe(s)),
                SessionCount: daySessions.Count,
                AvgRpe: rpeSessions.Count > 0 ? rpeSessions.Average(s => (double)s.Rpe) : 0,
                Atl: Math.Round(RollingAvg(srpeByDate, date, 7), 1),
                Ctl: Math.Round(RollingAvg(srpeByDate, date, 28), 1),
                Tsb: Math.Round(RollingAvg(srpeByDate, date, 28) - RollingAvg(srpeByDate, date, 7), 1)
            );
        }).ToList();

        return new AthleteLoadVm(
            UserId: userId,
            CurrentAtl: Math.Round(atl, 1),
            CurrentCtl: Math.Round(ctl, 1),
            CurrentTsb: Math.Round(tsb, 1),
            SessionsLast7d: sessions.Count(s => s.StartTime >= now.AddDays(-7)),
            MlLoadPrediction: mlLoad,
            DailySummary: dailySummary
        );
    }
}
