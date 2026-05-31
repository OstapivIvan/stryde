using Stryde.Domain.Enums;

namespace Stryde.Application.Common.Models;

public record NormalizedTrackerData(
    string ExternalActivityId,
    string UserId,
    DataSource Source,
    WorkoutType WorkoutType,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    int DurationMinutes,
    double? AverageHeartRate,
    double? PeakHeartRate,
    double? MinHeartRate,
    double? TimeAbove85PercentHRmaxMinutes,
    string? HeartRateZonesJson,
    string RawDataJson,
    string? RouteJson = null,
    double? DistanceMeters = null
);
