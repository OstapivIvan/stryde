using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace Stryde.Application.Athletes.Queries.GetAthleteRecommendations;

/// <summary>
/// Generates personalised workout recommendations for the athlete's next session.
/// Reads the cached daily readiness prediction (or triggers one if missing),
/// then calls the ML recommender. Persists recommendations back to MlPrediction.
/// </summary>
public record GetAthleteRecommendationsQuery(
    string UserId,
    string AthleteGoal = "base_fitness"
) : IRequest<AthleteRecommendationsVm>;

public class GetAthleteRecommendationsQueryHandler(
    IApplicationDbContext db,
    IMlIntelligenceService ml) : IRequestHandler<GetAthleteRecommendationsQuery, AthleteRecommendationsVm>
{
    public async Task<AthleteRecommendationsVm> Handle(
        GetAthleteRecommendationsQuery request,
        CancellationToken cancellationToken)
    {
        var userId = request.UserId;
        var athleteGoal = NormalizeAthleteGoal(request.AthleteGoal);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        //  Get (or use cached) readiness 
        var cached = await db.MlPredictions
            .FirstOrDefaultAsync(p => p.UserId == userId && p.PredictionDate == today,
                cancellationToken);

        // Always fetch latest metric — needed for ACWR regardless of cache
        var latestMetric = await db.TrainingLoadMetrics
            .Where(m => m.UserId == userId)
            .OrderByDescending(m => m.CalculatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        double readiness, fatigue, tsb;
        if (cached is not null)
        {
            readiness = cached.ReadinessScore;
            fatigue = cached.FatigueLevel;
            tsb = cached.Tsb;
        }
        else
        {
            tsb = latestMetric?.TrainingStressBalance ?? 0;
            readiness = Math.Clamp(50.0 + tsb * 0.8, 5, 100);
            fatigue = Math.Clamp(50.0 - tsb * 0.7, 0, 100);
        }

        // ACWR = ATL / CTL (safe zone 0.8–1.3; default 1.0 when no data)
        var atl7d = latestMetric?.AcuteTrainingLoad ?? 0;
        var ctl28d = latestMetric?.ChronicTrainingLoad ?? 0;
        var acwr = ctl28d > 0 ? Math.Round(atl7d / ctl28d, 3) : 1.0;

        //  Workout type preferences from history 
        var now = DateTimeOffset.UtcNow;
        var recentSessions = await db.WorkoutSessions
            .Where(s => s.UserId == userId && s.StartTime >= now.AddDays(-30))
            .OrderByDescending(s => s.StartTime)
            .ToListAsync(cancellationToken);

        var preferredTypes = recentSessions
            .GroupBy(s => (int)s.WorkoutType)
            .OrderByDescending(g => g.Count())
            .Select(g => g.Key)
            .ToList();

        var recentTypes = recentSessions
            .Take(7)
            .Select(s => (int)s.WorkoutType)
            .Distinct()
            .ToList();

        var sessions7d = recentSessions.Count(s => s.StartTime >= now.AddDays(-7));
        var avgRpe7d = recentSessions
            .Where(s => s.StartTime >= now.AddDays(-7))
            .Select(s => (double?)s.Rpe)
            .DefaultIfEmpty(null)
            .Average();

        //  Extended context for v1.3.0 improvements 

        // Injury risk proxy: stored 0–100 in MlPrediction, ML expects 0–1
        double? injuryRisk = cached is not null ? cached.InjuryRiskProxy / 100.0 : null;

        // Hard/easy alternation: inspect the most recent session
        var mostRecentSession = recentSessions.FirstOrDefault();
        var yesterdayIntensity = mostRecentSession is not null
            ? RpeToIntensity(mostRecentSession.Rpe)
            : null;
        var yesterdayWorkoutType = mostRecentSession is not null
            ? (int?)mostRecentSession.WorkoutType
            : null;

        // Monotony detection: session counts per type in last 7 days
        var sessionsPerType7d = recentSessions
            .Where(s => s.StartTime >= now.AddDays(-7))
            .GroupBy(s => (int)s.WorkoutType)
            .ToDictionary(g => g.Key, g => g.Count());

        // Personalised duration: 30-day average duration per workout type
        var avgDurationPerType = recentSessions
            .GroupBy(s => (int)s.WorkoutType)
            .ToDictionary(g => g.Key, g => g.Average(s => (double)s.DurationMinutes));

        // RPE feedback: 30-day average RPE per workout type
        var avgRpePerType = recentSessions
            .Where(s => s.Rpe > 0)
            .GroupBy(s => (int)s.WorkoutType)
            .ToDictionary(g => g.Key, g => g.Average(s => (double)s.Rpe));

        // Days since last completed session (real value, not capped)
        var lastCompletedSession = recentSessions.FirstOrDefault()
            ?? await db.WorkoutSessions
                .Where(s => s.UserId == userId && s.Status == Domain.Enums.SessionStatus.Completed)
                .OrderByDescending(s => s.StartTime)
                .FirstOrDefaultAsync(cancellationToken);
        var daysSinceLast = lastCompletedSession is null
            ? 30
            : (int)(now - lastCompletedSession.StartTime).TotalDays;

        //  Call ML recommender
        var mlResult = await ml.GetRecommendationsAsync(new MlRecommendationRequest(
            UserId: userId,
            ReadinessScore: readiness,
            FatigueLevel: fatigue,
            Tsb: tsb,
            Acwr: acwr,
            SessionsLast7d: sessions7d,
            AvgRpeLast7d: avgRpe7d,
            PreferredWorkoutTypes: preferredTypes,
            RecentWorkoutTypes: recentTypes,
            AthleteGoal: athleteGoal,
            InjuryRisk: injuryRisk,
            YesterdayIntensity: yesterdayIntensity,
            YesterdayWorkoutType: yesterdayWorkoutType,
            SessionsPerType7d: sessionsPerType7d.Count > 0 ? sessionsPerType7d : null,
            AvgDurationPerType: avgDurationPerType.Count > 0 ? avgDurationPerType : null,
            AvgRpePerType: avgRpePerType.Count > 0 ? avgRpePerType : null,
            DaysSinceLastSession: daysSinceLast
        ), cancellationToken);

        // Some clients may still send legacy goal values; retry once with a safe default.
        if (mlResult is null && athleteGoal != "base_fitness")
        {
            mlResult = await ml.GetRecommendationsAsync(new MlRecommendationRequest(
                UserId: userId,
                ReadinessScore: readiness,
                FatigueLevel: fatigue,
                Tsb: tsb,
                Acwr: acwr,
                SessionsLast7d: sessions7d,
                AvgRpeLast7d: avgRpe7d,
                PreferredWorkoutTypes: preferredTypes,
                RecentWorkoutTypes: recentTypes,
                AthleteGoal: "base_fitness",
                InjuryRisk: injuryRisk,
                YesterdayIntensity: yesterdayIntensity,
                YesterdayWorkoutType: yesterdayWorkoutType,
                SessionsPerType7d: sessionsPerType7d.Count > 0 ? sessionsPerType7d : null,
                AvgDurationPerType: avgDurationPerType.Count > 0 ? avgDurationPerType : null,
                AvgRpePerType: avgRpePerType.Count > 0 ? avgRpePerType : null,
                DaysSinceLastSession: daysSinceLast
            ), cancellationToken);
        }

        if (mlResult is not null && cached is not null)
        {
            cached.RecommendationsJson = JsonSerializer.Serialize(mlResult.Recommendations);
            cached.OverallAdvice = mlResult.OverallAdvice;
            cached.ShouldRest = mlResult.ShouldRest;
            await db.SaveChangesAsync(cancellationToken);
        }

        //  Build view model 
        var recs = mlResult?.Recommendations.Select(r => new RecommendedWorkoutDto(
            Rank: r.Rank,
            WorkoutType: r.WorkoutType,
            WorkoutTypeName: r.WorkoutTypeName,
            Intensity: r.Intensity,
            SuggestedDurationMinutes: r.SuggestedDurationMinutes,
            SuggestedRpeMin: r.SuggestedRpeRange.Length > 0 ? r.SuggestedRpeRange[0] : 3,
            SuggestedRpeMax: r.SuggestedRpeRange.Length > 1 ? r.SuggestedRpeRange[1] : 6,
            Reason: r.Reason,
            Score: r.Score
        )).ToList() ?? FallbackRecommendations(readiness);

        return new AthleteRecommendationsVm(
            UserId: userId,
            ReadinessScore: readiness,
            Recommendations: recs,
            OverallAdvice: mlResult?.OverallAdvice ?? DefaultAdvice(readiness),
            ShouldRest: mlResult?.ShouldRest ?? readiness < 20,
            ModelVersion: mlResult?.ModelVersion ?? "fallback"
        );
    }

    private static string DefaultAdvice(double readiness) => readiness >= 65
        ? "Readiness is good — go for a solid training session today."
        : "Take it easy today — a light session or rest will serve you better.";

    private static List<RecommendedWorkoutDto> FallbackRecommendations(double readiness) =>
    [
        new(1, readiness >= 65 ? 0 : 5,
            readiness >= 65 ? "Running" : "Yoga",
            readiness >= 65 ? "moderate" : "recovery",
            readiness >= 65 ? 45 : 30,
            readiness >= 65 ? 5 : 1,
            readiness >= 65 ? 6 : 3,
            "Recommendation based on your current training load.",
            0.5)
    ];

    /// <summary>
    /// Maps an integer RPE (1–10) to the matching intensity label used by the ML service.
    /// </summary>
    private static string RpeToIntensity(int rpe) => rpe switch
    {
        <= 3 => "recovery",
        <= 5 => "easy",
        <= 6 => "moderate",
        <= 7 => "tempo",
        <= 8 => "interval",
        _ => "threshold",
    };

    private static string NormalizeAthleteGoal(string? goal)
    {
        if (string.IsNullOrWhiteSpace(goal))
            return "base_fitness";

        return goal.Trim().ToLowerInvariant() switch
        {
            "base_fitness" or "base" or "general" or "general_fitness" => "base_fitness",
            "endurance" or "cardio" => "endurance",
            "strength" or "muscle" => "strength",
            "performance" or "sport" => "performance",
            "recovery" or "restoration" => "recovery",
            _ => "base_fitness"
        };
    }
}
