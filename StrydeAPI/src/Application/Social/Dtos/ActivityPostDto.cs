namespace Stryde.Application.Social.Dtos;

public record ActivityPostDto(
    int Id,
    string UserId,
    string UserDisplayName,
    string? Caption,
    string? ImageUrls,
    int? WorkoutSessionId,
    WorkoutSessionSummaryDto? WorkoutSummary,
    int LikeCount,
    int CommentCount,
    bool IsLikedByMe,
    bool IsFollowingAuthor,
    string Visibility,
    DateTimeOffset CreatedAt
);

public record WorkoutSessionSummaryDto(
    int Id,
    string WorkoutType,
    int DurationMinutes,
    double? DistanceMeters,
    int? Rpe,
    double? SRpe,
    DateTimeOffset StartTime
);
