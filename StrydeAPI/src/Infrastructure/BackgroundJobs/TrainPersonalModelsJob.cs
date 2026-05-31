using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using Stryde.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Quartz;

namespace Stryde.Infrastructure.BackgroundJobs;

/// <summary>
/// Daily job that trains a per-athlete Ridge regression model (HR features → perceived RPE)
/// for every athlete who has ≥10 sessions with both logged RPE and HR data recorded.
///
/// The trained model is persisted on the ML service via <c>/train-srpe-model</c> and is
/// subsequently used by <c>/predict-rpe</c> at HR-recording time to fill
/// <see cref="Domain.Entities.TrainingLoadMetric.PersonalSrpe"/> with a personalised,
/// Ridge-predicted load estimate (predicted_rpe × duration).
/// </summary>
[DisallowConcurrentExecution]
public class TrainPersonalModelsJob(
    IApplicationDbContext db,
    IMlIntelligenceService ml,
    ILogger<TrainPersonalModelsJob> logger)
    : IJob
{
    /// <summary>Minimum number of sessions with both RPE and HR data required to train the Ridge model.</summary>
    public const int MinRidgeSessions = 10;

    public static readonly JobKey Key = new("train-personal-models", "stryde");

    public async Task Execute(IJobExecutionContext context)
    {
        logger.LogInformation("TrainPersonalModelsJob started at {Time}", DateTimeOffset.UtcNow);
        var ct = context.CancellationToken;

        // Athletes with ≥10 completed sessions where they logged RPE AND HR data was recorded.
        var candidateUserIds = await db.WorkoutSessions
            .Where(s => s.Status == SessionStatus.Completed
                     && s.Rpe > 0
                     && s.TrainingLoadMetric != null
                     && s.HeartRateData != null)
            .GroupBy(s => s.UserId)
            .Where(g => g.Count() >= MinRidgeSessions)
            .Select(g => g.Key)
            .ToListAsync(ct);

        if (candidateUserIds.Count == 0)
        {
            logger.LogInformation(
                "TrainPersonalModelsJob: no athletes with {Min}+ RPE+HR sessions", MinRidgeSessions);
            return;
        }

        logger.LogInformation(
            "TrainPersonalModelsJob: training Ridge model for {Count} athlete(s)", candidateUserIds.Count);

        foreach (var userId in candidateUserIds)
            await TrainRidgeForAthleteAsync(userId, ct);

        logger.LogInformation("TrainPersonalModelsJob completed");
    }

    private async Task TrainRidgeForAthleteAsync(string userId, CancellationToken ct)
    {
        try
        {
            var sessions = await db.WorkoutSessions
                .Include(s => s.HeartRateData)
                .Include(s => s.TrainingLoadMetric)
                .Where(s => s.UserId == userId
                         && s.Status == SessionStatus.Completed
                         && s.Rpe > 0
                         && s.HeartRateData != null
                         && s.TrainingLoadMetric != null)
                .ToListAsync(ct);

            if (sessions.Count < MinRidgeSessions)
                return;

            var userProfile = await db.UserProfiles
                .FirstOrDefaultAsync(p => p.UserId == userId, ct);

            var hrMax = userProfile?.MaxHeartRate ?? 190;
            var hrRest = userProfile?.RestingHeartRate ?? 60;
            var hrRange = hrMax - hrRest;

            var samples = sessions.Select(s =>
            {
                var hr = s.HeartRateData!;
                var tl = s.TrainingLoadMetric!;
                var dur = (double)s.DurationMinutes;
                var hrr = hrRange > 0
                    ? Math.Clamp((hr.AverageHeartRate - hrRest) / hrRange, 0.0, 1.0)
                    : 0.0;

                return new MlSrpeTrainingSample(
                    DurationMinutes: dur,
                    AthleteReportedRpe: (double)s.Rpe,
                    AvgHeartRate: hr.AverageHeartRate,
                    PeakHeartRate: hr.PeakHeartRate,
                    TimeAbove85PctHrMaxMinutes: hr.TimeAbove85PercentHRmaxMinutes,
                    HrReserveRatio: hrr,
                    PaceVariabilityCv: tl.PaceVariabilityCv,
                    AerobicDecouplingPct: tl.AerobicDecouplingPct,
                    DistanceMeters: s.DistanceMeters,
                    FosterSrpe: tl.SRpe,
                    TrackerSrpe: tl.SRpeTracker,
                    EdwardsTrImp: tl.EdwardsTrImp,
                    LucyTrImp: tl.LucyTrImp,
                    RelativeEffort: tl.RelativeEffort,
                    WorkoutType: (int)s.WorkoutType
                );
            }).ToList();

            var result = await ml.TrainSrpeModelAsync(
                new MlTrainSrpeModelRequest(userId, samples), ct);

            if (result is not null)
            {
                logger.LogInformation(
                    "TrainPersonalModelsJob Ridge: {UserId} R²={R2:F3} MAE={Mae:F3} n={N}",
                    userId, result.CvScores.R2Mean, result.CvScores.MaeMean, result.TrainingSamples);
            }
            else
            {
                logger.LogWarning(
                    "TrainPersonalModelsJob Ridge: ML service returned null for {UserId}", userId);
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "TrainPersonalModelsJob: failed for athlete {UserId}", userId);
        }
    }
}
