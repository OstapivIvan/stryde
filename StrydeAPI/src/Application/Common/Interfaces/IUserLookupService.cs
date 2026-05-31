namespace Stryde.Application.Common.Interfaces;

/// <summary>
/// Provides display names for identity user IDs without exposing the
/// Infrastructure Identity layer directly to the Application layer.
/// </summary>
public interface IUserLookupService
{
    /// <summary>
    /// Returns a userId → displayName mapping for the provided IDs.
    /// Unknown IDs fall back to the ID string itself.
    /// </summary>
    Task<IReadOnlyDictionary<string, string>> GetDisplayNamesAsync(
        IEnumerable<string> userIds,
        CancellationToken cancellationToken = default);

    Task<string> GetDisplayNameAsync(
        string userId,
        CancellationToken cancellationToken = default);
}
