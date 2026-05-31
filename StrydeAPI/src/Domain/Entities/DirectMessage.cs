namespace Stryde.Domain.Entities;

/// <summary>
/// A direct message sent between two users.
/// Conversations are derived by grouping messages on the (SenderId, RecipientId) pair.
/// </summary>
public class DirectMessage
{
    public int Id { get; set; }

    public required string SenderId { get; set; }

    public required string RecipientId { get; set; }

    public required string Content { get; set; }

    public DateTimeOffset SentAt { get; set; } = DateTimeOffset.UtcNow;

    public bool IsRead { get; set; }
}
