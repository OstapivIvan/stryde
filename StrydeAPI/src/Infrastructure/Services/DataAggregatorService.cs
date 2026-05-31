using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using Stryde.Domain.Entities;
using Stryde.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Stryde.Infrastructure.Services;

/// <summary>
/// Processes pre-parsed activity data (GPX/TCX/FIT imports) and persists
/// WorkoutSession, HeartRateData and TrainingLoadMetric records.
/// </summary>
public class DataAggregatorService(
    ApplicationDbContext dbContext,
    ISrpeCalculationService srpeCalculationService,
    ILogger<DataAggregatorService> logger)
    : IDataAggregatorService
{
    public async Task<int?> ProcessParsedActivityAsync(
        string userId,
        NormalizedTrackerData data,
        CancellationToken cancellationToken = default)
    {
        var profile = await dbContext.UserProfiles
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        return await PersistSingleActivityAsync(
            userId, data,
            profile ?? new UserProfile { UserId = userId },
            cancellationToken);
    }

    private async Task<int?> PersistSingleActivityAsync(
        string userId,
        NormalizedTrackerData item,
        UserProfile profile,
        CancellationToken cancellationToken)
    {
        var exists = await dbContext.WorkoutSessions
            .AnyAsync(s => s.UserId == userId && s.SessionName == item.ExternalActivityId, cancellationToken);

        if (exists)
        {
            logger.LogInformation("Activity {Id} already imported for user {UserId}, skipping", item.ExternalActivityId, userId);
            return null;
        }

        var session = new WorkoutSession
        {
            UserId          = userId,
            SessionName     = item.ExternalActivityId,
            WorkoutType     = item.WorkoutType,
            StartTime       = item.StartTime,
            EndTime         = item.EndTime,
            DurationMinutes = item.DurationMinutes,
            Rpe             = 0,
            Status          = Domain.Enums.SessionStatus.Completed,
            RouteJson       = item.RouteJson,
            DistanceMeters  = item.DistanceMeters,
        };

        if (item.AverageHeartRate.HasValue && profile.MaxHeartRate > 0 && profile.RestingHeartRate > 0)
        {
            var trackerInput = new TrackerSrpeInput(
                AverageHeartRate:               item.AverageHeartRate.Value,
                RestingHeartRate:               profile.RestingHeartRate,
                MaxHeartRate:                   profile.MaxHeartRate,
                TimeAbove85PercentHRmaxMinutes: item.TimeAbove85PercentHRmaxMinutes ?? 0,
                DurationMinutes:                item.DurationMinutes);

            var srpeResult      = srpeCalculationService.CalculateTrackerSRpe(trackerInput);
            session.Rpe         = (int)Math.Round(srpeResult.RpeEstimate);
            session.SRpe        = srpeCalculationService.CalculateFosterSRpe(session.Rpe, item.DurationMinutes);
            session.SRpeTracker = srpeResult.SRpeTracker;

            dbContext.WorkoutSessions.Add(session);
            await dbContext.SaveChangesAsync(cancellationToken);

            dbContext.HeartRateData.Add(new HeartRateData
            {
                WorkoutSessionId               = session.Id,
                UserId                         = userId,
                AverageHeartRate               = item.AverageHeartRate.Value,
                PeakHeartRate                  = item.PeakHeartRate ?? item.AverageHeartRate.Value,
                MinHeartRate                   = item.MinHeartRate  ?? item.AverageHeartRate.Value,
                TimeAbove85PercentHRmaxMinutes = item.TimeAbove85PercentHRmaxMinutes ?? 0,
                Source                         = item.Source,
                HeartRateZonesJson             = item.HeartRateZonesJson,
                RawDataJson                    = item.RawDataJson,
                RecordedAt                     = item.StartTime,
            });

            dbContext.TrainingLoadMetrics.Add(new TrainingLoadMetric
            {
                UserId           = userId,
                WorkoutSessionId = session.Id,
                SRpe             = session.SRpe ?? 0,
                RpeEstimate      = srpeResult.RpeEstimate,
                IntensityFactor  = srpeResult.IntensityFactor,
                SRpeTracker      = srpeResult.SRpeTracker,
                CalculatedAt     = DateTimeOffset.UtcNow,
            });

            await dbContext.SaveChangesAsync(cancellationToken);
        }
        else
        {
            dbContext.WorkoutSessions.Add(session);
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        return session.Id;
    }
}
