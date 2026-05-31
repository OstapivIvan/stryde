using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ardalis.GuardClauses;
using System.Text.Json;
using HRDataEntity = Stryde.Domain.Entities.HeartRateData;

namespace Stryde.Application.HeartRateTracking.Commands.RecordHeartRateData;

public record RecordHeartRateDataCommand : IRequest
{
    public int WorkoutSessionId { get; init; }
    public double AverageHeartRate { get; init; }
    public double PeakHeartRate { get; init; }
    public double MinHeartRate { get; init; }
    public double TimeAbove85PercentHRmaxMinutes { get; init; }
    public DataSource Source { get; init; } = DataSource.Manual;
    public string? HeartRateZonesJson { get; init; }
    public string? RawDataJson { get; init; }
}

public class RecordHeartRateDataCommandHandler(
    IApplicationDbContext context,
    IUser user,
    ISrpeCalculationService srpeService,
    IMlIntelligenceService ml)
    : IRequestHandler<RecordHeartRateDataCommand>
{
    public async Task Handle(RecordHeartRateDataCommand request, CancellationToken cancellationToken)
    {
        var session = await context.WorkoutSessions
            .Include(s => s.HeartRateData)
            .Include(s => s.TrainingLoadMetric)
            .FirstOrDefaultAsync(s => s.Id == request.WorkoutSessionId && s.UserId == user.Id, cancellationToken);

        Guard.Against.NotFound(request.WorkoutSessionId, session);

        var userProfile = await context.UserProfiles
            .FirstOrDefaultAsync(p => p.UserId == user.Id, cancellationToken);

        Guard.Against.Null(userProfile, message: "User profile not found. Please set up your biometric data first.");

        var hrData = session.HeartRateData ?? new HRDataEntity
        {
            WorkoutSessionId = session.Id,
            UserId = user.Id!
        };

        hrData.AverageHeartRate = request.AverageHeartRate;
        hrData.PeakHeartRate = request.PeakHeartRate;
        hrData.MinHeartRate = request.MinHeartRate;
        hrData.TimeAbove85PercentHRmaxMinutes = request.TimeAbove85PercentHRmaxMinutes;
        hrData.Source = request.Source;
        hrData.HeartRateZonesJson = request.HeartRateZonesJson;
        hrData.RawDataJson = request.RawDataJson;
        hrData.RecordedAt = DateTimeOffset.UtcNow;

        if (session.HeartRateData == null)
            context.HeartRateData.Add(hrData);

        // Recalculate tracker sRPE
        var trackerResult = srpeService.CalculateTrackerSRpe(new TrackerSrpeInput(
            AverageHeartRate: request.AverageHeartRate,
            RestingHeartRate: userProfile.RestingHeartRate,
            MaxHeartRate: userProfile.MaxHeartRate,
            TimeAbove85PercentHRmaxMinutes: request.TimeAbove85PercentHRmaxMinutes,
            DurationMinutes: session.DurationMinutes
        ));

        // Relative Effort (Bannister TRIMP)
        var reResult = srpeService.CalculateRelativeEffort(new RelativeEffortInput(
            AverageHeartRate: request.AverageHeartRate,
            PeakHeartRate: request.PeakHeartRate,
            RestingHeartRate: userProfile.RestingHeartRate,
            MaxHeartRate: userProfile.MaxHeartRate,
            TimeAbove85PercentHRmaxMinutes: request.TimeAbove85PercentHRmaxMinutes,
            DurationMinutes: session.DurationMinutes
        ));

        session.SRpeTracker = trackerResult.SRpeTracker;

        // Store computed zones in HeartRateData
        hrData.HeartRateZonesJson = JsonSerializer.Serialize(reResult.Zones);

        // Upsert TrainingLoadMetric
        var metric = await context.TrainingLoadMetrics
            .FirstOrDefaultAsync(m => m.WorkoutSessionId == session.Id, cancellationToken);

        if (metric == null)
        {
            metric = new TrainingLoadMetric
            {
                UserId = user.Id!,
                WorkoutSessionId = session.Id
            };
            context.TrainingLoadMetrics.Add(metric);
        }

        // Edward's TRIMP
        var edwardsResult = srpeService.CalculateEdwardsTrImp(new EdwardsTrImpInput(reResult.Zones));

        // Lucy's TRIMP
        var lucyResult = srpeService.CalculateLucyTrImp(new LucyTrImpInput(
            AverageHeartRate: request.AverageHeartRate,
            RestingHeartRate: userProfile.RestingHeartRate,
            MaxHeartRate: userProfile.MaxHeartRate,
            DurationMinutes: session.DurationMinutes
        ));

        // Pace Variability + Aerobic Decoupling — require GPS route points
        double? paceVariabilityCv = null;
        double? aerobicDecouplingPct = null;

        var track = await context.WorkoutTracks
            .Include(t => t.Points)
            .FirstOrDefaultAsync(t => t.WorkoutSessionId == session.Id, cancellationToken);

        if (track?.Points is { Count: >= 4 })
        {
            var orderedPoints = track.Points
                .OrderBy(p => p.CapturedAt)
                .ToList();

            // Build pace samples from consecutive points
            var paceSamples = BuildPaceSamples(orderedPoints);
            if (paceSamples.Count >= 2)
            {
                var pvResult = srpeService.CalculatePaceVariability(paceSamples);
                paceVariabilityCv = pvResult.CoefficientOfVariationPct;

                var decouplingInput = BuildDecouplingInput(orderedPoints);
                if (decouplingInput is not null)
                {
                    var dcResult = srpeService.CalculateAerobicDecoupling(decouplingInput);
                    aerobicDecouplingPct = dcResult.DecouplingPct;
                }
            }
        }

        metric.SRpe = session.SRpe ?? srpeService.CalculateFosterSRpe(session.Rpe, session.DurationMinutes);
        metric.IntensityFactor = trackerResult.IntensityFactor;

        // ── Ridge RPE prediction (always runs when HR data is recorded) ─────────
        // For sessions WITHOUT logged RPE: Ridge → RpeEstimate and PersonalSrpe.
        // For sessions WITH logged RPE: Ridge provides PersonalSrpe (an ML-refined
        // load estimate using more features than simple Foster RPE × Duration).
        var hrReserveRatio = (userProfile.MaxHeartRate > userProfile.RestingHeartRate)
            ? Math.Clamp(
                (request.AverageHeartRate - userProfile.RestingHeartRate)
                    / (double)(userProfile.MaxHeartRate - userProfile.RestingHeartRate),
                0.0, 1.0)
            : 0.0;

        var ridgePrediction = await ml.PredictRpeAsync(new MlPredictRpeRequest(
            AthleteId:                     user.Id!,
            DurationMinutes:               session.DurationMinutes,
            AvgHeartRate:                  request.AverageHeartRate,
            TimeAbove85PctHrMaxMinutes:    request.TimeAbove85PercentHRmaxMinutes,
            HrReserveRatio:                hrReserveRatio,
            DistanceMeters:                session.DistanceMeters ?? 0.0,
            TrackerSrpe:                   trackerResult.SRpeTracker,
            EdwardsTrImp:                  edwardsResult.Trimp,
            LucyTrImp:                     lucyResult.Trimp,
            WorkoutType:                   (int)session.WorkoutType
        ), cancellationToken);

        if (ridgePrediction is not null)
        {
            // PersonalSrpe: Ridge RPE × duration — best per-athlete load estimate.
            metric.PersonalSrpe = Math.Round(ridgePrediction.PredictedRpe * session.DurationMinutes, 1);

            // RpeEstimate only meaningful when athlete didn't log their own RPE.
            metric.RpeEstimate = session.Rpe == 0 ? ridgePrediction.PredictedRpe : null;
        }
        else
        {
            // ML service unavailable — fallback formula for RpeEstimate only.
            metric.PersonalSrpe = null;
            metric.RpeEstimate  = session.Rpe == 0 ? trackerResult.RpeEstimate : null;
        }
        metric.SRpeTracker = trackerResult.SRpeTracker;
        metric.RelativeEffort = reResult.RelativeEffort;
        metric.EdwardsTrImp = edwardsResult.Trimp;
        metric.LucyTrImp = lucyResult.Trimp;
        metric.PaceVariabilityCv = paceVariabilityCv;
        metric.AerobicDecouplingPct = aerobicDecouplingPct;
        metric.HrZonesJson = JsonSerializer.Serialize(reResult.Zones);
        metric.CalculatedAt = DateTimeOffset.UtcNow;

        // ── ATL / CTL / TSB (Foster sRPE, normalised to TSS scale) ───────────
        // ATL  = avg daily sRPE over 7 days  / 6  → TSS-equivalent acute load
        // CTL  = avg daily sRPE over 28 days / 6  → TSS-equivalent chronic load
        // TSB  = CTL − ATL                        → form (positive = fresh)
        // NormFactor 6: sRPE_max/hr = 600, TSS threshold/hr = 100 → 600/100 = 6
        const double NormFactor = 6.0;

        var sessionTime = session.StartTime;

        // Effective sRPE for the current session: use Tracker when RPE was not logged
        // (SRpeTracker is set in memory but not yet flushed to DB, so we handle it manually)
        var currentEffectiveSRpe = (session.SRpe ?? 0.0) > 0
            ? (session.SRpe ?? 0.0)
            : trackerResult.SRpeTracker;

        var atlSum = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id
                     && s.Id != session.Id
                     && s.StartTime >= sessionTime.AddDays(-6)
                     && s.StartTime <= sessionTime)
            .SumAsync(s => (s.SRpe ?? 0.0) > 0
                ? (s.SRpe ?? 0.0)
                : (s.SRpeTracker ?? 0.0), cancellationToken)
            + currentEffectiveSRpe;

        var ctlSum = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id
                     && s.Id != session.Id
                     && s.StartTime >= sessionTime.AddDays(-27)
                     && s.StartTime <= sessionTime)
            .SumAsync(s => (s.SRpe ?? 0.0) > 0
                ? (s.SRpe ?? 0.0)
                : (s.SRpeTracker ?? 0.0), cancellationToken)
            + currentEffectiveSRpe;

        var atl = atlSum  / 7.0  / NormFactor;
        var ctl = ctlSum  / 28.0 / NormFactor;

        metric.AcuteTrainingLoad    = Math.Round(atl, 1);
        metric.ChronicTrainingLoad  = Math.Round(ctl, 1);
        metric.TrainingStressBalance = Math.Round(ctl - atl, 1);

        // Auto-update HRmax in profile if this session's peak HR is a new personal best
        if (request.PeakHeartRate > 0 && request.PeakHeartRate > userProfile.MaxHeartRate)
        {
            userProfile.MaxHeartRate = (int)Math.Round(request.PeakHeartRate);
        }

        await context.SaveChangesAsync(cancellationToken);
    }

    private static List<PaceSample> BuildPaceSamples(List<RoutePoint> points)
    {
        var samples = new List<PaceSample>(points.Count - 1);

        for (var i = 1; i < points.Count; i++)
        {
            var prev = points[i - 1];
            var curr = points[i];

            var elapsedSeconds = (curr.CapturedAt - prev.CapturedAt).TotalSeconds;
            if (elapsedSeconds <= 0) continue;

            var distanceM = Haversine(prev.Latitude, prev.Longitude, curr.Latitude, curr.Longitude);
            if (distanceM < 1) continue;

            // pace in sec/km
            var paceSecPerKm = elapsedSeconds / distanceM * 1000.0;
            if (paceSecPerKm is > 60 and < 3600)
                samples.Add(new PaceSample(paceSecPerKm));
        }

        return samples;
    }

    private static AerobicDecouplingInput? BuildDecouplingInput(List<RoutePoint> points)
    {
        var mid = points.Count / 2;
        var firstHalf = points.Take(mid).ToList();
        var secondHalf = points.Skip(mid).ToList();

        if (firstHalf.Count < 2 || secondHalf.Count < 2) return null;

        double AvgHr(List<RoutePoint> pts)
        {
            var withHr = pts.Where(p => p.HeartRateBpm.HasValue).ToList();
            return withHr.Count > 0 ? withHr.Average(p => p.HeartRateBpm!.Value) : 0;
        }

        double AvgPace(List<RoutePoint> pts)
        {
            var paces = BuildPaceSamples(pts);
            return paces.Count > 0 ? paces.Average(s => s.PaceSecPerKm) : 0;
        }

        var firstHr   = AvgHr(firstHalf);
        var secondHr  = AvgHr(secondHalf);
        var firstPace = AvgPace(firstHalf);
        var secondPace = AvgPace(secondHalf);

        if (firstHr <= 0 || secondHr <= 0 || firstPace <= 0 || secondPace <= 0)
            return null;

        return new AerobicDecouplingInput(firstPace, secondPace, firstHr, secondHr);
    }

    private static double Haversine(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6_371_000;
        var dLat = (lat2 - lat1) * Math.PI / 180;
        var dLon = (lon2 - lon1) * Math.PI / 180;
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2)
              + Math.Cos(lat1 * Math.PI / 180) * Math.Cos(lat2 * Math.PI / 180)
              * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return R * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }
}
