using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.Workouts.Queries.GetWorkouts;

public class WorkoutDto : IMapFrom<Workout>
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public WorkoutType WorkoutType { get; set; }
    public string WorkoutTypeName => WorkoutType.ToString();
    public DateOnly? PlannedDate { get; set; }
    public int? PlannedDurationMinutes { get; set; }
    public bool IsTemplate { get; set; }
    public int SessionCount { get; set; }
    public DateTimeOffset Created { get; set; }
    public DateTimeOffset LastModified { get; set; }

    public void Mapping(Profile profile)
    {
        profile.CreateMap<Workout, WorkoutDto>()
            .ForMember(d => d.SessionCount, opt => opt.MapFrom(s => s.Sessions.Count));
    }
}
