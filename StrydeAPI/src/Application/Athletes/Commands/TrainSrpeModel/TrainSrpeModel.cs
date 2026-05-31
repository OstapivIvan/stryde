using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Application.Athletes.Commands.TrainSrpeModel;

public record TrainSrpeModelCommand : IRequest<MlTrainSrpeModelResponse?>;

public class TrainSrpeModelCommandHandler(
    IApplicationDbContext context,
    IUser user,
    IMlIntelligenceService mlService)
    : IRequestHandler<TrainSrpeModelCommand, MlTrainSrpeModelResponse?>
{
    public async Task<MlTrainSrpeModelResponse?> Handle(
        TrainSrpeModelCommand request,
        CancellationToken cancellationToken)
    {
        // Load all completed sessions where athlete reported their RPE
        var sessions = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id && s.AthleteReportedRpe.HasValue)
            .Include(s => s.HeartRateData)
            .Include(s => s.TrainingLoadMetric)
            .OrderBy(s => s.StartTime)
            .ToListAsync(cancellationToken);

        if (sessions.Count < 5)
            return null; // Not enough data — ML service requires minimum 5

        var samples = sessions.Select(s =>
        {
            var hr = s.HeartRateData;
            var metric = s.TrainingLoadMetric;

            double? hrReserveRatio = metric?.RpeEstimate.HasValue == true
                ? metric.RpeEstimate / 10.0  // RPE_est was calculated as 10 × ratio
                : null;

            return new MlSrpeTrainingSample(
                DurationMinutes: s.DurationMinutes,
                AthleteReportedRpe: s.AthleteReportedRpe!.Value,
                AvgHeartRate: hr?.AverageHeartRate,
                PeakHeartRate: hr?.PeakHeartRate,
                TimeAbove85PctHrMaxMinutes: hr?.TimeAbove85PercentHRmaxMinutes,
                HrReserveRatio: hrReserveRatio,
                PaceVariabilityCv: metric?.PaceVariabilityCv,
                AerobicDecouplingPct: metric?.AerobicDecouplingPct,
                DistanceMeters: s.DistanceMeters,
                FosterSrpe: s.SRpe,
                TrackerSrpe: s.SRpeTracker,
                EdwardsTrImp: metric?.EdwardsTrImp,
                LucyTrImp: metric?.LucyTrImp,
                RelativeEffort: metric?.RelativeEffort,
                WorkoutType: (int)s.WorkoutType
            );
        }).ToList();

        return await mlService.TrainSrpeModelAsync(
            new MlTrainSrpeModelRequest(user.Id!, samples),
            cancellationToken);
    }
}
