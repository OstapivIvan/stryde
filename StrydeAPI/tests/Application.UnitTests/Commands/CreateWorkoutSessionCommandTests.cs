using Microsoft.EntityFrameworkCore;
using Moq;
using NUnit.Framework;
using Shouldly;
using Stryde.Application.Common.Interfaces;
using Stryde.Application.WorkoutSessions.Commands.CreateWorkoutSession;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.UnitTests.Commands;

[TestFixture]
public class CreateWorkoutSessionCommandTests
{
    private Mock<IApplicationDbContext> _contextMock = null!;
    private Mock<IUser>                 _userMock    = null!;
    private Mock<ISrpeCalculationService> _srpeMock  = null!;
    private CreateWorkoutSessionCommandHandler _handler = null!;

    [SetUp]
    public void SetUp()
    {
        _contextMock = new Mock<IApplicationDbContext>();
        _userMock    = new Mock<IUser>();
        _srpeMock    = new Mock<ISrpeCalculationService>();

        var dbSetMock = new Mock<DbSet<WorkoutSession>>();
        _contextMock.Setup(c => c.WorkoutSessions).Returns(dbSetMock.Object);
        _contextMock
            .Setup(c => c.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        _handler = new CreateWorkoutSessionCommandHandler(
            _contextMock.Object,
            _userMock.Object,
            _srpeMock.Object);
    }

    [Test]
    public async Task Handle_ValidCommand_CallsFosterSRpe()
    {
        _userMock.Setup(u => u.Id).Returns("user-1");
        _srpeMock.Setup(s => s.CalculateFosterSRpe(7, 60)).Returns(420.0);

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Running,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-1),
            DurationMinutes = 60,
            Rpe             = 7,
        };

        await _handler.Handle(command, CancellationToken.None);

        _srpeMock.Verify(s => s.CalculateFosterSRpe(7, 60), Times.Once);
    }

    [Test]
    public async Task Handle_ZeroRpe_SkipsSRpeCalculation()
    {
        _userMock.Setup(u => u.Id).Returns("user-1");

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Running,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-1),
            DurationMinutes = 45,
            Rpe             = 0,
        };

        await _handler.Handle(command, CancellationToken.None);

        _srpeMock.Verify(s => s.CalculateFosterSRpe(It.IsAny<int>(), It.IsAny<int>()), Times.Never);
    }

    [Test]
    public async Task Handle_ValidCommand_PersistsSessionAndSavesChanges()
    {
        _userMock.Setup(u => u.Id).Returns("user-1");
        _srpeMock.Setup(s => s.CalculateFosterSRpe(It.IsAny<int>(), It.IsAny<int>())).Returns(300.0);

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Cycling,
            StartTime       = DateTimeOffset.UtcNow.AddHours(-2),
            DurationMinutes = 90,
            Rpe             = 5,
        };

        await _handler.Handle(command, CancellationToken.None);

        _contextMock.Verify(c => c.WorkoutSessions.Add(It.IsAny<WorkoutSession>()), Times.Once);
        _contextMock.Verify(c => c.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Test]
    public void Handle_NullUserId_Throws()
    {
        _userMock.Setup(u => u.Id).Returns((string?)null);

        var command = new CreateWorkoutSessionCommand
        {
            WorkoutType     = WorkoutType.Running,
            StartTime       = DateTimeOffset.UtcNow,
            DurationMinutes = 30,
            Rpe             = 6,
        };

        Should.Throw<Exception>(() => _handler.Handle(command, CancellationToken.None).GetAwaiter().GetResult());
    }
}
