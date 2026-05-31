using Stryde.Application.Common.Mappings;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;
using AutoMapper;

namespace Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessionById;

public class WorkoutSessionDetailDto : IMapFrom<WorkoutSession>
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
    public DateTimeOffset? RpeReportedAt { get; set; }
    public bool RpeReportingPending { get; set; }
    public string? Notes { get; set; }
    public double? DistanceMeters { get; set; }
    public string? RouteJson { get; set; }
    public HeartRateDataDto? HeartRateData { get; set; }
    public TrainingLoadMetricDto? TrainingLoadMetric { get; set; }
    public DateTimeOffset Created { get; set; }

    //  Per-athlete Ridge model output 

    /// <summary>Ridge personal sRPE (predicted_rpe × duration). Null until model is trained.</summary>
    public double? PersonalSrpe { get; set; }

    /// <summary>Highest-confidence sRPE available: PersonalSrpe → SRpeTracker → SRpe.</summary>
    public double? PrimarySrpe { get; set; }

    public void Mapping(Profile profile)
    {
        profile.CreateMap<WorkoutSession, WorkoutSessionDetailDto>()
            .ForMember(d => d.PersonalSrpe, opt => opt.MapFrom(s => s.TrainingLoadMetric != null ? s.TrainingLoadMetric.PersonalSrpe : (double?)null))
            .ForMember(d => d.PrimarySrpe, opt => opt.Ignore());
    }
}

public class HeartRateDataDto : IMapFrom<Domain.Entities.HeartRateData>
{
    public double AverageHeartRate { get; set; }
    public double PeakHeartRate { get; set; }
    public double MinHeartRate { get; set; }
    public double TimeAbove85PercentHRmaxMinutes { get; set; }
    public string Source { get; set; } = string.Empty;
    public string? HeartRateZonesJson { get; set; }
    public string? RawDataJson { get; set; }
    public DateTimeOffset RecordedAt { get; set; }

    public void Mapping(Profile profile)
    {
        profile.CreateMap<Domain.Entities.HeartRateData, HeartRateDataDto>()
            .ForMember(d => d.Source, opt => opt.MapFrom(s => s.Source.ToString()));
    }
}

public class TrainingLoadMetricDto : IMapFrom<TrainingLoadMetric>
{
    public double SRpe { get; set; }
    public double? PersonalSrpe { get; set; }
    public double? RpeEstimate { get; set; }
    public double? IntensityFactor { get; set; }
    public double? SRpeTracker { get; set; }
    public double? RelativeEffort { get; set; }
    public double? EdwardsTrImp { get; set; }
    public double? LucyTrImp { get; set; }
    public double? PaceVariabilityCv { get; set; }
    public double? AerobicDecouplingPct { get; set; }
    public double? AcuteTrainingLoad { get; set; }
    public double? ChronicTrainingLoad { get; set; }
    public double? TrainingStressBalance { get; set; }
    public string? HrZonesJson { get; set; }
    public DateTimeOffset CalculatedAt { get; set; }
}
