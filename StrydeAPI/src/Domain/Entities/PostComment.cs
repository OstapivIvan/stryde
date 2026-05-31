using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

/// <summary>
/// A comment on an ActivityPost. Supports one level of reply threading via
/// ParentCommentId (top-level comments have ParentCommentId = null).
/// </summary>
public class PostComment : BaseAuditableEntity
{
    public required string UserId { get; set; }

    public int PostId { get; set; }
    public ActivityPost Post { get; set; } = null!;

    /// <summary>Comment body (max 500 chars).</summary>
    public required string Content { get; set; }

    /// <summary>Set for replies; null for top-level comments.</summary>
    public int? ParentCommentId { get; set; }
    public PostComment? ParentComment { get; set; }
    public ICollection<PostComment> Replies { get; } = new List<PostComment>();
}
