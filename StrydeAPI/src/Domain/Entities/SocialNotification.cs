namespace Stryde.Domain.Entities;

/// <summary>
/// In-app notification for social events (likes, comments, follows).
/// </summary>
public class SocialNotification
{
    public int Id { get; set; }

    /// <summary>User who receives this notification.</summary>
    public required string RecipientId { get; set; }

    /// <summary>Type: Like | Comment | Follow</summary>
    public required string Type { get; set; }

    public required string Message { get; set; }

    public int? RelatedEntityId { get; set; }

    public bool IsRead { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
