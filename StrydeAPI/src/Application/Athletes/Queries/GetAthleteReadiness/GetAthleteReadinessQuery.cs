using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace Stryde.Application.Athletes.Queries.GetAthleteReadiness;

/// <summary>
/// Returns the athlete's current readiness, fatigue level, and injury risk proxy.
/// Calls the ML service and refreshes today's MlPrediction snapshot on each request.
/// </summary>
public record GetAthleteReadinessQuery(string UserId) : IRequest<AthleteReadinessVm>;

public class GetAthleteReadinessQueryHandler(
    IApplicationDbContext db,
    IMlIntelligenceService ml) : IRequestHandler<GetAthleteReadinessQuery, AthleteReadinessVm>
{
    public async Task<AthleteReadinessVm> Handle(
        GetAthleteReadinessQuery request,
        CancellationToken cancellationToken)
    {
        var userId = request.UserId;
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        // Keep one row per UTC day, but refresh it every request (no serving cached values).
        var existingPrediction = await db.MlPredictions
            .FirstOrDefaultAsync(p => p.UserId == userId && p.PredictionDate == today,
                cancellationToken);

        //  Build readiness request from current load state 
        // Use the same SRPE-based daily rolling load logic as analytics trend:
        // ATL = 7-day sum of daily loads, CTL = 28-day average daily load × 7,
        // where days with no sessions contribute 0 load.
        var now = DateTimeOffset.UtcNow;
        var sessions28d = await db.WorkoutSessions
            .Where(s => s.UserId == userId
                && s.Status == Domain.Enums.SessionStatus.Completed
                && s.StartTime >= now.AddDays(-28))
            .OrderByDescending(s => s.StartTime)
            .ToListAsync(cancellationToken);

        var sessions7d = sessions28d.Where(s => s.StartTime >= now.AddDays(-7)).ToList();
        var sessions3d = sessions7d.Where(s => s.StartTime >= now.AddDays(-3)).ToList();

        var fromDate = DateOnly.FromDateTime(now.UtcDateTime.AddDays(-27));
        var toDate = DateOnly.FromDateTime(now.UtcDateTime);

        // Primary load: Foster when RPE was logged, Tracker as fallback for HR-only sessions
        static double EffectiveSRpe(Domain.Entities.WorkoutSession s) =>
            (s.SRpe ?? 0.0) > 0 ? (s.SRpe ?? 0.0) : (s.SRpeTracker ?? 0.0);

        var dailyLoads = sessions28d
            .GroupBy(s => DateOnly.FromDateTime(s.StartTime.UtcDateTime))
            .ToDictionary(g => g.Key, g => g.Sum(s => EffectiveSRpe(s)));

        // Tracker-first: for ML input that expects HR-based values
        var dailyLoadsTracker = sessions28d
            .GroupBy(s => DateOnly.FromDateTime(s.StartTime.UtcDateTime))
            .ToDictionary(g => g.Key, g => g.Sum(s => s.SRpeTracker ?? s.SRpe ?? 0));

        var allDates = Enumerable
            .Range(0, toDate.DayNumber - fromDate.DayNumber + 1)
            .Select(offset => fromDate.AddDays(offset))
            .ToList();

        // Normalise to TSS scale: NormFactor=6 (sRPE max/hr=600, TSS threshold/hr=100)
        const double NormFactor = 6.0;

        var atl = allDates
            .Where(d => d >= toDate.AddDays(-6))
            .Sum(d => dailyLoads.TryGetValue(d, out var load) ? load : 0)
            / 7.0 / NormFactor;

        var ctl = allDates
            .Average(d => dailyLoads.TryGetValue(d, out var load) ? load : 0)
            / NormFactor;

        var tsb = ctl - atl;

        var atlTracker = allDates
            .Where(d => d >= toDate.AddDays(-6))
            .Sum(d => dailyLoadsTracker.TryGetValue(d, out var load) ? load : 0)
            / 7.0 / NormFactor;

        var ctlTracker = allDates
            .Average(d => dailyLoadsTracker.TryGetValue(d, out var load) ? load : 0)
            / NormFactor;

        var tsbTracker = ctlTracker - atlTracker;

        var lastSession = sessions28d.Count > 0
            ? sessions28d.First()
            : await db.WorkoutSessions
                .Where(s => s.UserId == userId && s.Status == Domain.Enums.SessionStatus.Completed)
                .OrderByDescending(s => s.StartTime)
                .FirstOrDefaultAsync(cancellationToken);

        var daysSinceLast = lastSession is null
            ? 30
            : (int)(now - lastSession.StartTime).TotalDays;

        var hadRestYesterday = sessions7d
            .All(s => s.StartTime < now.AddDays(-1));

        // Exclude HR-only sessions (rpe=0) from RPE average so it isn't pulled down
        // Exclude HR-only sessions (rpe=0) from RPE average so it isn't pulled down
        var rpeSessions7d = sessions7d.Where(s => s.Rpe > 0).ToList();
        var avgRpe7d = rpeSessions7d.Count > 0
            ? rpeSessions7d.Average(s => (double)s.Rpe) : (double?)null;

        var totalDuration7d = sessions7d.Sum(s => (double)s.DurationMinutes);

        //  Call ML service 
        var mlResult = await ml.PredictReadinessAsync(new MlReadinessRequest(
            UserId: userId,
            Atl7d: atl,
            Ctl28d: ctl,
            Tsb: tsb,
            SessionsLast7d: sessions7d.Count,
            SessionsLast3d: sessions3d.Count,
            AvgRpeLast7d: avgRpe7d,
            TotalDurationLast7dMinutes: totalDuration7d,
            AvgRestingHrLast3d: null,
            DaysSinceLastSession: daysSinceLast,
            HadRestDayYesterday: hadRestYesterday,
            Atl7dTracker: atlTracker,
            Ctl28dTracker: ctlTracker,
            TsbTracker: tsbTracker
        ), cancellationToken);

        //  Persist refreshed snapshot for today 
        var prediction = existingPrediction ?? new Domain.Entities.MlPrediction
        {
            UserId = userId,
            PredictionDate = today,
        };

        prediction.ReadinessScore = mlResult?.ReadinessScore ?? FallbackReadiness(tsb);
        prediction.FatigueLevel = mlResult?.FatigueLevel ?? FallbackFatigue(atl, ctl);
        prediction.InjuryRiskProxy = mlResult?.InjuryRiskProxy ?? 0;
        prediction.ReadinessLabel = mlResult?.ReadinessLabel ?? "moderate";
        prediction.FatigueLabel = mlResult?.FatigueLabel ?? FallbackFatigueLabel(prediction.FatigueLevel);
        prediction.RecoveryRecommendation = mlResult?.RecoveryRecommendation;
        prediction.Confidence = mlResult?.Confidence ?? 0.5;
        prediction.Atl7d = atl;
        prediction.Ctl28d = ctl;
        prediction.Tsb = tsb;
        prediction.ModelVersion = mlResult?.ModelVersion ?? "fallback";

        if (existingPrediction is null)
            db.MlPredictions.Add(prediction);

        await db.SaveChangesAsync(cancellationToken);

        return new AthleteReadinessVm(
            UserId: userId,
            ReadinessScore: prediction.ReadinessScore,
            FatigueLevel: prediction.FatigueLevel,
            InjuryRiskProxy: prediction.InjuryRiskProxy,
            ReadinessLabel: prediction.ReadinessLabel ?? "moderate",
            FatigueLabel: prediction.FatigueLabel ?? "mild",
            RecoveryRecommendation: prediction.RecoveryRecommendation,
            Confidence: prediction.Confidence,
            Atl7d: atl,
            Ctl28d: ctl,
            Tsb: tsb,
            ModelVersion: prediction.ModelVersion ?? "fallback"
        );
    }

    // Simple TSB-based fallback when ML service is down
    private static double FallbackReadiness(double tsb) =>
        Math.Clamp(50.0 + tsb * 0.8, 5, 100);

    private static double FallbackFatigue(double atl, double ctl) =>
        Math.Clamp(50.0 - (ctl - atl) * 0.7, 0, 100);

    private static string FallbackFatigueLabel(double fatigue) => fatigue switch
    {
        <= 20 => "fresh",
        <= 40 => "mild",
        <= 60 => "moderate",
        <= 80 => "high",
        _ => "severe"
    };
}
