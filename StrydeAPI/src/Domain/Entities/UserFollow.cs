namespace Stryde.Domain.Entities;

/// <summary>
/// Follow relationship: FollowerId follows FollowingId.
/// Composite primary key (FollowerId, FollowingId) — no duplicate follows.
/// </summary>
public class UserFollow
{
    /// <summary>The user who is doing the following.</summary>
    public required string FollowerId { get; set; }

    /// <summary>The user being followed.</summary>
    public required string FollowingId { get; set; }

    public DateTimeOffset FollowedAt { get; set; } = DateTimeOffset.UtcNow;
}
