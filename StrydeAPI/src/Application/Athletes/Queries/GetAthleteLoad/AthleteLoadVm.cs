using Stryde.Application.Common.Models;

namespace Stryde.Application.Athletes.Queries.GetAthleteLoad;

public record AthleteLoadVm(
    string UserId,
    double CurrentAtl,
    double CurrentCtl,
    double CurrentTsb,
    int SessionsLast7d,
    MlLoadPrediction? MlLoadPrediction,
    IReadOnlyList<DailyLoadSummaryDto> DailySummary
);

public record DailyLoadSummaryDto(
    DateOnly Date,
    double TotalSRpe,
    int SessionCount,
    double AvgRpe,
    double Atl,
    double Ctl,
    double Tsb
);
