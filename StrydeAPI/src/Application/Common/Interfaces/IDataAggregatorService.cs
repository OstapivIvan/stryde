using Stryde.Application.Common.Models;

namespace Stryde.Application.Common.Interfaces;

public interface IDataAggregatorService
{
    /// <summary>
    /// Persists a single pre-parsed activity (e.g. from GPX/TCX/FIT import) using
    /// the same pipeline as live tracker sync: creates WorkoutSession, HeartRateData
    /// and TrainingLoadMetric, skipping duplicates by external activity ID.
    /// </summary>
    /// <returns>The new WorkoutSession ID, or <c>null</c> if a duplicate was detected.</returns>
    Task<int?> ProcessParsedActivityAsync(string userId, NormalizedTrackerData data, CancellationToken cancellationToken = default);
}
