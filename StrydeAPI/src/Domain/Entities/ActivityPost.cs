using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

/// <summary>
/// A social activity post — optionally linked to a WorkoutSession.
/// Mirrors the Strava "activity" concept: athletes share workouts with
/// caption text, and other users can like and comment on them.
/// </summary>
public class ActivityPost : BaseAuditableEntity
{
    /// <summary>Identity user ID of the post author.</summary>
    public required string UserId { get; set; }

    /// <summary>Optional workout session this post shares with the feed.</summary>
    public int? WorkoutSessionId { get; set; }
    public WorkoutSession? WorkoutSession { get; set; }

    /// <summary>Free-text caption (max 1 000 chars).</summary>
    public string? Caption { get; set; }

    /// <summary>JSON-serialised list of image/photo URLs.</summary>
    public string? ImageUrls { get; set; }

    public PostVisibility Visibility { get; set; } = PostVisibility.Public;

    public ICollection<PostLike> Likes { get; } = new List<PostLike>();
    public ICollection<PostComment> Comments { get; } = new List<PostComment>();
}
