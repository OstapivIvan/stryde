using Stryde.Application.WorkoutSessions.Commands.CreateWorkoutSession;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;
using static Stryde.Application.FunctionalTests.Testing;

namespace Stryde.Application.FunctionalTests.WorkoutSessions;

[TestFixture]
public class CreateWorkoutSessionTests : BaseTestFixture
{
    [Test]
    public async Task Handle_ValidCommand_CreatesSession()
    {
        await RunAsDefaultUserAsync();

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Running,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-1),
            DurationMinutes = 60,
            Rpe             = 7,
            SessionName     = "Morning run",
        };

        var id = await SendAsync(command);

        var session = await FindAsync<WorkoutSession>(id);

        session.ShouldNotBeNull();
        session!.WorkoutType.ShouldBe(WorkoutType.Running);
        session.DurationMinutes.ShouldBe(60);
        session.Rpe.ShouldBe(7);
        session.SessionName.ShouldBe("Morning run");
        session.UserId.ShouldBe(GetUserId());
    }

    [Test]
    public async Task Handle_ValidCommand_CalculatesFosterSRpe()
    {
        await RunAsDefaultUserAsync();

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Cycling,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-2),
            DurationMinutes = 90,
            Rpe             = 6,
        };

        var id = await SendAsync(command);

        var session = await FindAsync<WorkoutSession>(id);

        session.ShouldNotBeNull();
        session!.SRpe.ShouldBe(540.0); // 6 × 90
    }

    [Test]
    public async Task Handle_ZeroRpe_SetsSRpeToZero()
    {
        await RunAsDefaultUserAsync();

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.WeightTraining,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-1),
            DurationMinutes = 45,
            Rpe             = 0,
        };

        var id = await SendAsync(command);

        var session = await FindAsync<WorkoutSession>(id);

        session.ShouldNotBeNull();
        session!.SRpe.ShouldBe(0);
    }

    [Test]
    public async Task Handle_WithNotes_PersistsNotes()
    {
        await RunAsDefaultUserAsync();

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Swimming,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-1),
            DurationMinutes = 40,
            Rpe             = 5,
            Notes           = "Felt strong today.",
        };

        var id = await SendAsync(command);

        var session = await FindAsync<WorkoutSession>(id);

        session.ShouldNotBeNull();
        session!.Notes.ShouldBe("Felt strong today.");
    }

    [Test]
    public async Task Handle_WithDistance_PersistsDistance()
    {
        await RunAsDefaultUserAsync();

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Running,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-1),
            DurationMinutes = 50,
            Rpe             = 7,
            DistanceMeters  = 10_000,
        };

        var id = await SendAsync(command);

        var session = await FindAsync<WorkoutSession>(id);

        session.ShouldNotBeNull();
        session!.DistanceMeters.ShouldBe(10_000);
    }

    [Test]
    public async Task Handle_RequiresAuthenticatedUser_ThrowsWhenNoUser()
    {
        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Running,
            StartTime       = DateTimeOffset.UtcNow,
            DurationMinutes = 30,
            Rpe             = 5,
        };

        await Should.ThrowAsync<Exception>(() => SendAsync(command));
    }
}
