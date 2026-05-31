using NUnit.Framework;
using Shouldly;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Domain.UnitTests.Entities;

[TestFixture]
public class WorkoutSessionTests
{

    [Test]
    public void Complete_SetsStatusToCompleted()
    {
        var session = MakeSession();
        session.Complete();
        session.Status.ShouldBe(SessionStatus.Completed);
    }

    [Test]
    public void Complete_SetsRpeReportingPendingTrue()
    {
        var session = MakeSession();
        session.Complete();
        session.RpeReportingPending.ShouldBeTrue();
    }

    [Test]
    public void Complete_SetsEndTimeWhenNotAlreadySet()
    {
        var session = MakeSession();
        session.EndTime.ShouldBeNull();
        session.Complete();
        session.EndTime.ShouldNotBeNull();
    }

    [Test]
    public void Complete_PreservesExistingEndTime()
    {
        var session = MakeSession();
        var existing = DateTimeOffset.UtcNow.AddMinutes(-5);
        session.EndTime = existing;
        session.Complete();
        session.EndTime.ShouldBe(existing);
    }

    [Test]
    public void Complete_AddsDomainEvent()
    {
        var session = MakeSession();
        session.Complete();
        session.DomainEvents.ShouldNotBeEmpty();
    }


    [Test]
    [TestCase(1)]
    [TestCase(5)]
    [TestCase(10)]
    public void ReportRpe_BoundaryValues_SetsAthleteReportedRpe(int rpe)
    {
        var session = MakeSession();
        session.ReportRpe(rpe);
        session.AthleteReportedRpe.ShouldBe(rpe);
    }

    [Test]
    public void ReportRpe_ValidRpe_ClearsReportingPendingFlag()
    {
        var session = MakeSession();
        session.Complete(); // sets RpeReportingPending = true
        session.ReportRpe(7);
        session.RpeReportingPending.ShouldBeFalse();
    }

    [Test]
    public void ReportRpe_ValidRpe_SetsRpeReportedAt()
    {
        var before = DateTimeOffset.UtcNow.AddSeconds(-1);
        var session = MakeSession();
        session.ReportRpe(6);
        session.RpeReportedAt.ShouldNotBeNull();
        session.RpeReportedAt!.Value.ShouldBeGreaterThan(before);
    }

    [Test]
    [TestCase(0)]
    [TestCase(11)]
    [TestCase(-1)]
    public void ReportRpe_OutOfRange_Throws(int invalidRpe)
        => Should.Throw<ArgumentOutOfRangeException>(() => MakeSession().ReportRpe(invalidRpe));

    [Test]
    public void ReportRpe_CalledTwice_UpdatesToLatestValue()
    {
        var session = MakeSession();
        session.ReportRpe(5);
        session.ReportRpe(9);
        session.AthleteReportedRpe.ShouldBe(9);
    }


    private static WorkoutSession MakeSession() => new()
    {
        UserId = "user-1",
        WorkoutType = WorkoutType.Running,
        StartTime = DateTimeOffset.UtcNow.AddHours(-1),
        DurationMinutes = 60,
        Rpe = 6,
    };
}
