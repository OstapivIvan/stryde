using Stryde.Domain.Common;

namespace Stryde.Domain.Entities;

/// <summary>
/// One-time token sent to an athlete to accept a coaching relationship.
/// Expires after 7 days; single-use.
/// </summary>
public class CoachInvite : BaseEntity
{
    public required string Token     { get; set; }
    public required string CoachId   { get; set; }
    public required string AthleteId { get; set; }

    public DateTimeOffset CreatedAt  { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset ExpiresAt  { get; set; }

    public bool IsUsed { get; set; }

    /// <summary>FK to the relationship created on accept.</summary>
    public int? RelationshipId { get; set; }
    public CoachAthleteRelationship? Relationship { get; set; }

    public bool IsValid => !IsUsed && ExpiresAt > DateTimeOffset.UtcNow;
}
