using Stryde.Domain.Common;
using Stryde.Domain.Entities;

namespace Stryde.Domain.Events;

public class WorkoutCreatedEvent : BaseEvent
{
    public WorkoutCreatedEvent(Workout workout) => Workout = workout;

    public Workout Workout { get; }
}
