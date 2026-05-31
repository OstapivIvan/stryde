using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;

namespace Stryde.Infrastructure.Services;

/// <summary>
/// Implements sRPE calculation methods:
/// - Classic Foster method: sRPE = RPE × Duration
/// - Extended tracker-based method using heart rate data
/// </summary>
public class SrpeCalculationService : ISrpeCalculationService
{
    /// <inheritdoc/>
    public double CalculateFosterSRpe(int rpe, int durationMinutes)
    {
        if (rpe < 1 || rpe > 10)
            throw new ArgumentOutOfRangeException(nameof(rpe), "RPE must be between 1 and 10.");
        if (durationMinutes <= 0)
            throw new ArgumentOutOfRangeException(nameof(durationMinutes), "Duration must be positive.");

        return rpe * durationMinutes;
    }

    /// <inheritdoc/>
    public SrpeTrackerResult CalculateTrackerSRpe(TrackerSrpeInput input)
    {
        var hrRange = input.MaxHeartRate - input.RestingHeartRate;
        if (hrRange <= 0)
            throw new ArgumentException("MaxHeartRate must be greater than RestingHeartRate.");

        // RPE_est = 10 × (HRavg - HRrest) / (HRmax - HRrest)
        var rpeEstimate = 10.0 * (input.AverageHeartRate - input.RestingHeartRate) / hrRange;
        rpeEstimate = Math.Clamp(rpeEstimate, 1.0, 10.0);

        // IntensityFactor = 1 + (TimeHR>85% / Duration)
        var intensityFactor = input.DurationMinutes > 0
            ? 1.0 + (input.TimeAbove85PercentHRmaxMinutes / input.DurationMinutes)
            : 1.0;

        // sRPE_tracker = RPE_est × Duration × IntensityFactor
        var sRpeTracker = rpeEstimate * input.DurationMinutes * intensityFactor;

        return new SrpeTrackerResult(
            RpeEstimate: Math.Round(rpeEstimate, 2),
            IntensityFactor: Math.Round(intensityFactor, 3),
            SRpeTracker: Math.Round(sRpeTracker, 1)
        );
    }

    /// <inheritdoc/>
    public RelativeEffortResult CalculateRelativeEffort(RelativeEffortInput input)
    {
        var maxHR = (double)input.MaxHeartRate;
        var restHR = (double)input.RestingHeartRate;
        var hrRange = maxHR - restHR;

        if (hrRange <= 0)
            throw new ArgumentException("MaxHeartRate must be greater than RestingHeartRate.");

        var duration = (double)input.DurationMinutes;
        var timeHigh = Math.Min(input.TimeAbove85PercentHRmaxMinutes, duration);
        var timeLow = duration - timeHigh;

        double trimp;

        if (timeHigh > 0 && timeLow > 0)
        {
            // Split: high-intensity portion (above 85% HRmax) vs remainder
            var estimatedHRhigh = maxHR * 0.91;
            var estimatedHRlow = Math.Clamp(
                (input.AverageHeartRate * duration - estimatedHRhigh * timeHigh) / timeLow,
                restHR, maxHR * 0.84);

            var ratioHigh = Math.Clamp((estimatedHRhigh - restHR) / hrRange, 0.0, 1.0);
            var ratioLow  = Math.Clamp((estimatedHRlow  - restHR) / hrRange, 0.0, 1.0);

            trimp = timeHigh * ratioHigh * 0.64 * Math.Exp(1.92 * ratioHigh)
                  + timeLow  * ratioLow  * 0.64 * Math.Exp(1.92 * ratioLow);
        }
        else
        {
            var ratio = Math.Clamp((input.AverageHeartRate - restHR) / hrRange, 0.0, 1.0);
            trimp = duration * ratio * 0.64 * Math.Exp(1.92 * ratio);
        }

        // Scale to a Strava-comparable range (~1.5× raw TRIMP)
        var relativeEffort = Math.Round(trimp * 1.5, 0);

        var zones = EstimateZones(input, maxHR, restHR, duration, timeHigh, timeLow);

        return new RelativeEffortResult(relativeEffort, zones);
    }

    /// <inheritdoc/>
    public EdwardsTrImpResult CalculateEdwardsTrImp(EdwardsTrImpInput input)
    {
        // Zone weights as published by Edwards (1993): Z1=1, Z2=2, Z3=3, Z4=4, Z5=5
        var trimp = input.Zones.Zone1Minutes * 1
                  + input.Zones.Zone2Minutes * 2
                  + input.Zones.Zone3Minutes * 3
                  + input.Zones.Zone4Minutes * 4
                  + input.Zones.Zone5Minutes * 5;

        return new EdwardsTrImpResult(Math.Round(trimp, 1));
    }

    /// <inheritdoc/>
    public LucyTrImpResult CalculateLucyTrImp(LucyTrImpInput input)
    {
        var hrRange = input.MaxHeartRate - input.RestingHeartRate;
        if (hrRange <= 0)
            throw new ArgumentException("MaxHeartRate must be greater than RestingHeartRate.");

        // HR reserve ratio: (HRavg - HRrest) / (HRmax - HRrest)
        var ratio = Math.Clamp(
            (input.AverageHeartRate - input.RestingHeartRate) / hrRange,
            0.0, 1.0);

        // Lucy's formula (Stagno et al.): TRIMP = D × ratio × e^(b × ratio), b=1.92
        var trimp = input.DurationMinutes * ratio * Math.Exp(1.92 * ratio);

        return new LucyTrImpResult(
            HrReserveRatio: Math.Round(ratio, 3),
            Trimp: Math.Round(trimp, 1));
    }

    /// <inheritdoc/>
    public PaceVariabilityResult CalculatePaceVariability(IReadOnlyList<PaceSample> samples)
    {
        var validPaces = samples
            .Where(s => s.PaceSecPerKm > 0 && s.PaceSecPerKm < 3600)
            .Select(s => s.PaceSecPerKm)
            .ToList();

        if (validPaces.Count < 2)
            return new PaceVariabilityResult(0, 0, 0);

        var mean = validPaces.Average();
        var variance = validPaces.Average(p => Math.Pow(p - mean, 2));
        var stdDev = Math.Sqrt(variance);
        var cv = mean > 0 ? stdDev / mean * 100.0 : 0;

        return new PaceVariabilityResult(
            MeanPaceSecPerKm: Math.Round(mean, 1),
            StdDevPaceSecPerKm: Math.Round(stdDev, 2),
            CoefficientOfVariationPct: Math.Round(cv, 2));
    }

    /// <inheritdoc/>
    public AerobicDecouplingResult CalculateAerobicDecoupling(AerobicDecouplingInput input)
    {
        if (input.FirstHalfAvgPaceSecPerKm <= 0 || input.SecondHalfAvgPaceSecPerKm <= 0
            || input.FirstHalfAvgHr <= 0 || input.SecondHalfAvgHr <= 0)
            throw new ArgumentException("All averages must be positive.");

        // Pa:Hr ratio = (1/pace) / HR — higher means better efficiency (faster at lower HR)
        // Using 1/pace as a proxy for speed (inverted: lower pace = faster)
        var ratioFirst  = (1.0 / input.FirstHalfAvgPaceSecPerKm)  / input.FirstHalfAvgHr;
        var ratioSecond = (1.0 / input.SecondHalfAvgPaceSecPerKm) / input.SecondHalfAvgHr;

        // Decoupling% = (ratioFirst - ratioSecond) / ratioFirst × 100
        // Positive value = HR drifted up (or pace slowed) in the 2nd half
        var decoupling = ratioFirst > 0
            ? (ratioFirst - ratioSecond) / ratioFirst * 100.0
            : 0.0;

        return new AerobicDecouplingResult(
            PaHrRatioFirst: Math.Round(ratioFirst * 1e5, 4),
            PaHrRatioSecond: Math.Round(ratioSecond * 1e5, 4),
            DecouplingPct: Math.Round(decoupling, 2));
    }

    private static HrZoneDistribution EstimateZones(
        RelativeEffortInput input, double maxHR, double restHR,
        double duration, double timeHigh, double timeLow)
    {
        // Zone boundaries (% of HRmax)
        var z2Start = maxHR * 0.60;
        var z3Start = maxHR * 0.70;
        var z4Start = maxHR * 0.80;
        var z5Start = maxHR * 0.90;

        // Z5: estimate from how far peak HR exceeds 90% HRmax
        var peakRatio = input.PeakHeartRate > z5Start
            ? Math.Clamp((input.PeakHeartRate - z5Start) / (maxHR * 0.10), 0.0, 1.0)
            : 0.0;
        var z5 = timeHigh * peakRatio * 0.35;
        var z4 = timeHigh - z5;

        // Z1-3: distribute low-intensity time by avg HR for that portion
        double z1, z2, z3;
        if (timeLow > 0)
        {
            var estimatedHRhigh = maxHR * 0.91;
            var hrLow = Math.Clamp(
                (input.AverageHeartRate * duration - estimatedHRhigh * timeHigh) / timeLow,
                restHR, z4Start);

            if (hrLow <= z2Start)
            {
                z1 = timeLow; z2 = 0; z3 = 0;
            }
            else if (hrLow <= z3Start)
            {
                var r = (hrLow - z2Start) / (z3Start - z2Start);
                z2 = timeLow * r; z1 = timeLow - z2; z3 = 0;
            }
            else
            {
                var r = (hrLow - z3Start) / (z4Start - z3Start);
                z3 = timeLow * r;
                z2 = timeLow * (1 - r) * 0.7;
                z1 = timeLow - z2 - z3;
            }
        }
        else { z1 = 0; z2 = 0; z3 = 0; }

        return new HrZoneDistribution(
            Zone1Minutes: Math.Round(Math.Max(0, z1), 1),
            Zone2Minutes: Math.Round(Math.Max(0, z2), 1),
            Zone3Minutes: Math.Round(Math.Max(0, z3), 1),
            Zone4Minutes: Math.Round(Math.Max(0, z4), 1),
            Zone5Minutes: Math.Round(Math.Max(0, z5), 1)
        );
    }
}
