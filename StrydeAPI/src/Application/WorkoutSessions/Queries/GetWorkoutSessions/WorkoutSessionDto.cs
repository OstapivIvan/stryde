using AutoMapper;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessions;

public class WorkoutSessionDto : IMapFrom<WorkoutSession>
{
    public int Id { get; set; }
    public int? WorkoutId { get; set; }
    public string? SessionName { get; set; }
    public WorkoutType WorkoutType { get; set; }
    public string WorkoutTypeName => WorkoutType.ToString();
    public SessionStatus Status { get; set; }
    public string StatusName => Status.ToString();
    public DateTimeOffset StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
    public int DurationMinutes { get; set; }
    public int Rpe { get; set; }
    public double? SRpe { get; set; }
    public double? SRpeTracker { get; set; }
    public int? AthleteReportedRpe { get; set; }
    public bool RpeReportingPending { get; set; }
    public string? Notes { get; set; }
    public double? DistanceMeters { get; set; }
    public bool HasRoute { get; set; }
    public DateTimeOffset Created { get; set; }

    //  Per-athlete Ridge model output 

    /// <summary>Personalised sRPE from the Ridge model (predicted_rpe × duration). Null until model is trained.</summary>
    public double? PersonalSrpe { get; set; }

    /// <summary>Highest-confidence sRPE: PersonalSrpe → SRpeTracker → SRpe.</summary>
    public double? PrimarySrpe { get; set; }

    /// <summary>Ridge-predicted RPE estimate (HR-only sessions). Null when athlete logged their own RPE.</summary>
    public double? RpeEstimate { get; set; }

    public void Mapping(Profile profile)
    {
        profile.CreateMap<WorkoutSession, WorkoutSessionDto>()
            .ForMember(d => d.HasRoute, opt => opt.MapFrom(s => s.RouteJson != null))
            .ForMember(d => d.PersonalSrpe, opt => opt.MapFrom(s => s.TrainingLoadMetric != null ? s.TrainingLoadMetric.PersonalSrpe : (double?)null))
            .ForMember(d => d.PrimarySrpe, opt => opt.Ignore())
            .ForMember(d => d.RpeEstimate, opt => opt.MapFrom(s => s.TrainingLoadMetric != null ? s.TrainingLoadMetric.RpeEstimate : (double?)null));
    }
}

/// <summary>Lightweight summary for nested views (e.g. inside WorkoutDetailDto).</summary>
public class WorkoutSessionSummaryDto : IMapFrom<WorkoutSession>
{
    public int Id { get; set; }
    public SessionStatus Status { get; set; }
    public DateTimeOffset StartTime { get; set; }
    public int DurationMinutes { get; set; }
    public int Rpe { get; set; }
    public double? SRpe { get; set; }
}
