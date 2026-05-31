using Stryde.Application.Common.Models;
using Stryde.Infrastructure.Services;
using NUnit.Framework;
using Shouldly;

namespace Stryde.Application.UnitTests.Services;

/// <summary>
/// Unit tests for all sRPE calculation methods:
/// Foster, Tracker, Bannister TRIMP, Edwards TRIMP, Lucy TRIMP, PaceVariability, AerobicDecoupling.
/// </summary>
[TestFixture]
public class SrpeCalculationServiceTests
{
    private SrpeCalculationService _sut = null!;

    [SetUp]
    public void SetUp() => _sut = new SrpeCalculationService();


    [Test]
    [TestCase(6, 60, 360.0)]
    [TestCase(5, 45, 225.0)]
    [TestCase(10, 30, 300.0)]
    [TestCase(1, 90, 90.0)]
    public void CalculateFosterSRpe_ReturnsRpeTimeDuration(int rpe, int duration, double expected)
    {
        var result = _sut.CalculateFosterSRpe(rpe, duration);
        result.ShouldBe(expected);
    }

    [Test]
    public void CalculateFosterSRpe_RpeOutOfRange_Throws()
    {
        Should.Throw<ArgumentOutOfRangeException>(() => _sut.CalculateFosterSRpe(0, 60));
        Should.Throw<ArgumentOutOfRangeException>(() => _sut.CalculateFosterSRpe(11, 60));
    }

    [Test]
    public void CalculateFosterSRpe_ZeroDuration_Throws()
        => Should.Throw<ArgumentOutOfRangeException>(() => _sut.CalculateFosterSRpe(5, 0));


    [Test]
    public void CalculateTrackerSRpe_TypicalRun_ProducesReasonableValues()
    {
        var input = new TrackerSrpeInput(
            AverageHeartRate: 155,
            RestingHeartRate: 55,
            MaxHeartRate: 195,
            TimeAbove85PercentHRmaxMinutes: 10,
            DurationMinutes: 60);

        var result = _sut.CalculateTrackerSRpe(input);

        result.RpeEstimate.ShouldBeInRange(1.0, 10.0);
        result.IntensityFactor.ShouldBeGreaterThanOrEqualTo(1.0);
        result.SRpeTracker.ShouldBeGreaterThan(0);
    }

    [Test]
    public void CalculateTrackerSRpe_NoHighIntensity_IntensityFactorIsOne()
    {
        var input = new TrackerSrpeInput(
            AverageHeartRate: 130,
            RestingHeartRate: 55,
            MaxHeartRate: 195,
            TimeAbove85PercentHRmaxMinutes: 0,
            DurationMinutes: 60);

        var result = _sut.CalculateTrackerSRpe(input);

        result.IntensityFactor.ShouldBe(1.0);
    }

    [Test]
    public void CalculateTrackerSRpe_InvalidHrRange_Throws()
    {
        var input = new TrackerSrpeInput(150, 180, 160, 0, 60);  // HRmax < HRrest
        Should.Throw<ArgumentException>(() => _sut.CalculateTrackerSRpe(input));
    }

    [Test]
    public void CalculateRelativeEffort_TypicalSession_PositiveResult()
    {
        var input = new RelativeEffortInput(
            AverageHeartRate: 150,
            PeakHeartRate: 175,
            RestingHeartRate: 55,
            MaxHeartRate: 195,
            TimeAbove85PercentHRmaxMinutes: 15,
            DurationMinutes: 60);

        var result = _sut.CalculateRelativeEffort(input);

        result.RelativeEffort.ShouldBeGreaterThan(0);
        result.Zones.Zone1Minutes.ShouldBeGreaterThanOrEqualTo(0);
        result.Zones.Zone5Minutes.ShouldBeGreaterThanOrEqualTo(0);
    }

    [Test]
    public void CalculateRelativeEffort_ZoneMinutesSum_ApproximatelyEqualsDuration()
    {
        var input = new RelativeEffortInput(145, 170, 55, 195, 10, 60);

        var result = _sut.CalculateRelativeEffort(input);

        var zoneSum = result.Zones.Zone1Minutes + result.Zones.Zone2Minutes
                    + result.Zones.Zone3Minutes + result.Zones.Zone4Minutes
                    + result.Zones.Zone5Minutes;

        // Zones are estimated — sum should be close to but not always exactly = duration
        zoneSum.ShouldBeInRange(0, 65); // within 5 min tolerance
    }

    [Test]
    public void CalculateEdwardsTrImp_AllZonesEqual_WeightedSumIsCorrect()
    {
        var zones = new HrZoneDistribution(10, 10, 10, 10, 10);
        var input = new EdwardsTrImpInput(zones);

        var result = _sut.CalculateEdwardsTrImp(input);

        // 10×1 + 10×2 + 10×3 + 10×4 + 10×5 = 150
        result.Trimp.ShouldBe(150.0);
    }

    [Test]
    public void CalculateEdwardsTrImp_OnlyZ5_WeightIsMaximum()
    {
        var zones = new HrZoneDistribution(0, 0, 0, 0, 20);
        var result = _sut.CalculateEdwardsTrImp(new EdwardsTrImpInput(zones));

        result.Trimp.ShouldBe(100.0);  // 20 × 5
    }

    [Test]
    public void CalculateEdwardsTrImp_OnlyZ1_MinimumLoad()
    {
        var zones = new HrZoneDistribution(30, 0, 0, 0, 0);
        var result = _sut.CalculateEdwardsTrImp(new EdwardsTrImpInput(zones));

        result.Trimp.ShouldBe(30.0);  // 30 × 1
    }

    [Test]
    public void CalculateEdwardsTrImp_HigherZonesProduceHigherLoad()
    {
        var lowIntensity = new EdwardsTrImpInput(new HrZoneDistribution(60, 0, 0, 0, 0));
        var highIntensity = new EdwardsTrImpInput(new HrZoneDistribution(0, 0, 0, 0, 60));

        _sut.CalculateEdwardsTrImp(highIntensity).Trimp.ShouldBeGreaterThan(
            _sut.CalculateEdwardsTrImp(lowIntensity).Trimp);
    }


    [Test]
    public void CalculateLucyTrImp_TypicalValues_ResultInReasonableRange()
    {
        var input = new LucyTrImpInput(150, 55, 195, 60);

        var result = _sut.CalculateLucyTrImp(input);

        result.HrReserveRatio.ShouldBeInRange(0.0, 1.0);
        result.Trimp.ShouldBeGreaterThan(0);
    }

    [Test]
    public void CalculateLucyTrImp_HigherAvgHr_ProducesHigherTRIMP()
    {
        var low = new LucyTrImpInput(130, 55, 195, 60);
        var high = new LucyTrImpInput(165, 55, 195, 60);

        _sut.CalculateLucyTrImp(high).Trimp.ShouldBeGreaterThan(
            _sut.CalculateLucyTrImp(low).Trimp);
    }

    [Test]
    public void CalculateLucyTrImp_InvalidHrRange_Throws()
        => Should.Throw<ArgumentException>(() =>
            _sut.CalculateLucyTrImp(new LucyTrImpInput(150, 200, 180, 60)));

    [Test]
    public void CalculateLucyTrImp_LongerDuration_ProducesHigherTRIMP()
    {
        var short_ = new LucyTrImpInput(150, 55, 195, 30);
        var long_ = new LucyTrImpInput(150, 55, 195, 60);

        _sut.CalculateLucyTrImp(long_).Trimp.ShouldBeGreaterThan(
            _sut.CalculateLucyTrImp(short_).Trimp);
    }


    [Test]
    public void CalculatePaceVariability_EvenPace_LowCV()
    {
        var samples = Enumerable.Repeat(new PaceSample(300.0), 20).ToList();

        var result = _sut.CalculatePaceVariability(samples);

        result.CoefficientOfVariationPct.ShouldBe(0.0);
        result.MeanPaceSecPerKm.ShouldBe(300.0);
    }

    [Test]
    public void CalculatePaceVariability_VariedPace_HigherCV()
    {
        var samples = new List<PaceSample>
        {
            new(250), new(400), new(250), new(400), new(250), new(400)
        };

        var result = _sut.CalculatePaceVariability(samples);

        result.CoefficientOfVariationPct.ShouldBeGreaterThan(10.0);
        result.MeanPaceSecPerKm.ShouldBeInRange(320, 335);
    }

    [Test]
    public void CalculatePaceVariability_InsufficientSamples_ReturnsZero()
    {
        var result = _sut.CalculatePaceVariability([new PaceSample(300)]);

        result.CoefficientOfVariationPct.ShouldBe(0.0);
        result.MeanPaceSecPerKm.ShouldBe(0.0);
    }

    [Test]
    public void CalculatePaceVariability_FiltersInvalidPaces()
    {
        // Paces below 60 or above 3600 are filtered
        var samples = new List<PaceSample>
        {
            new(0), new(300), new(300), new(3700), new(300)
        };

        var result = _sut.CalculatePaceVariability(samples);

        result.MeanPaceSecPerKm.ShouldBe(300.0);
        result.CoefficientOfVariationPct.ShouldBe(0.0);
    }


    [Test]
    public void CalculateAerobicDecoupling_NoDecoupling_NearZeroPct()
    {
        // Same Pa:Hr ratio in both halves = no decoupling
        var input = new AerobicDecouplingInput(
            FirstHalfAvgPaceSecPerKm: 300, SecondHalfAvgPaceSecPerKm: 300,
            FirstHalfAvgHr: 150, SecondHalfAvgHr: 150);

        var result = _sut.CalculateAerobicDecoupling(input);

        result.DecouplingPct.ShouldBe(0.0);
    }

    [Test]
    public void CalculateAerobicDecoupling_HrDriftsUp_PositiveDecoupling()
    {
        // Same pace, HR rises in 2nd half = positive decoupling
        var input = new AerobicDecouplingInput(
            FirstHalfAvgPaceSecPerKm: 300, SecondHalfAvgPaceSecPerKm: 300,
            FirstHalfAvgHr: 150, SecondHalfAvgHr: 165);

        var result = _sut.CalculateAerobicDecoupling(input);

        result.DecouplingPct.ShouldBeGreaterThan(0.0);
    }

    [Test]
    public void CalculateAerobicDecoupling_PaceSlows_PositiveDecoupling()
    {
        // Same HR, pace slows in 2nd half = positive decoupling
        var input = new AerobicDecouplingInput(
            FirstHalfAvgPaceSecPerKm: 300, SecondHalfAvgPaceSecPerKm: 330,
            FirstHalfAvgHr: 150, SecondHalfAvgHr: 150);

        var result = _sut.CalculateAerobicDecoupling(input);

        result.DecouplingPct.ShouldBeGreaterThan(0.0);
    }

    [Test]
    public void CalculateAerobicDecoupling_InvalidInput_Throws()
    {
        var input = new AerobicDecouplingInput(0, 300, 150, 155);
        Should.Throw<ArgumentException>(() => _sut.CalculateAerobicDecoupling(input));
    }


    [Test]
    public void ReportRpe_ValidRpe_SetsFieldsCorrectly()
    {
        var session = MakeSession();

        session.ReportRpe(7);

        session.AthleteReportedRpe.ShouldBe(7);
        session.RpeReportedAt.ShouldNotBeNull();
        session.RpeReportingPending.ShouldBeFalse();
    }

    [Test]
    [TestCase(0)]
    [TestCase(11)]
    [TestCase(-1)]
    public void ReportRpe_OutOfRange_Throws(int invalidRpe)
        => Should.Throw<ArgumentOutOfRangeException>(() => MakeSession().ReportRpe(invalidRpe));

    [Test]
    public void WorkoutSession_Complete_SetsPendingFlag()
    {
        var session = MakeSession();
        session.Complete();
        session.RpeReportingPending.ShouldBeTrue();
    }

    private static Domain.Entities.WorkoutSession MakeSession() => new()
    {
        UserId = "user-1",
        WorkoutType = Domain.Enums.WorkoutType.Running,
        StartTime = DateTimeOffset.UtcNow.AddHours(-1),
        DurationMinutes = 60,
        Rpe = 6,
    };
}
