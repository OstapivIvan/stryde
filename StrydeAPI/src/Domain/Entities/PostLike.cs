namespace Stryde.Domain.Entities;

/// <summary>
/// A like on an ActivityPost. Composite primary key (UserId, PostId) — one
/// like per user per post, enforced both at the DB level and in application logic.
/// </summary>
public class PostLike
{
    public required string UserId { get; set; }

    public int PostId { get; set; }
    public ActivityPost Post { get; set; } = null!;

    public DateTimeOffset LikedAt { get; set; } = DateTimeOffset.UtcNow;
}
