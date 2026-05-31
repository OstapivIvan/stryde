using Stryde.Application.Common.Interfaces;
using Stryde.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;

namespace Stryde.Infrastructure.Services;

/// <summary>
/// Resolves Identity user IDs to display names (UserName) for social features.
/// Uses UserManager so it remains consistent with Identity's own caching.
/// </summary>
public class UserLookupService(UserManager<ApplicationUser> userManager) : IUserLookupService
{
    public async Task<IReadOnlyDictionary<string, string>> GetDisplayNamesAsync(
        IEnumerable<string> userIds,
        CancellationToken cancellationToken = default)
    {
        var result = new Dictionary<string, string>();
        foreach (var id in userIds.Distinct())
        {
            cancellationToken.ThrowIfCancellationRequested();
            var appUser = await userManager.FindByIdAsync(id);
            // Prefer DisplayName, then UserName, then Email prefix, then raw ID
            result[id] = (!string.IsNullOrWhiteSpace(appUser?.DisplayName) ? appUser.DisplayName : null)
                ?? appUser?.UserName
                ?? appUser?.Email?.Split('@')[0]
                ?? id;
        }
        return result;
    }

    public async Task<string> GetDisplayNameAsync(
        string userId,
        CancellationToken cancellationToken = default)
    {
        var appUser = await userManager.FindByIdAsync(userId);
        return (!string.IsNullOrWhiteSpace(appUser?.DisplayName) ? appUser.DisplayName : null)
            ?? appUser?.UserName
            ?? appUser?.Email?.Split('@')[0]
            ?? userId;
    }
}
