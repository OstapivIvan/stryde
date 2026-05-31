using Stryde.Domain.Common;
using Stryde.Domain.Enums;

namespace Stryde.Domain.Entities;

/// <summary>
/// Links a coach user to an athlete user. Created when a coach sends an invite;
/// becomes Active when the athlete accepts.
/// </summary>
public class CoachAthleteRelationship : BaseAuditableEntity
{
    public required string CoachId   { get; set; }
    public required string AthleteId { get; set; }

    public CoachRelationshipStatus Status { get; set; } = CoachRelationshipStatus.Pending;

    /// <summary>Set when the athlete accepts the invite.</summary>
    public DateTimeOffset? ActivatedAt { get; set; }

    /// <summary>Set when either party revokes access.</summary>
    public DateTimeOffset? RevokedAt { get; set; }

    /// <summary>Optional note from the coach when sending the invite.</summary>
    public string? InviteNote { get; set; }
}
