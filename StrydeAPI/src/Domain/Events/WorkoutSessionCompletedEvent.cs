using Stryde.Domain.Common;
using Stryde.Domain.Entities;

namespace Stryde.Domain.Events;

public class WorkoutSessionCompletedEvent : BaseEvent
{
    public WorkoutSessionCompletedEvent(WorkoutSession session) => Session = session;

    public WorkoutSession Session { get; }
}
