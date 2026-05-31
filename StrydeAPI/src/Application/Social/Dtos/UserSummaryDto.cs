namespace Stryde.Application.Social.Dtos;

public record UserSummaryDto(
    string UserId,
    string DisplayName,
    int FollowerCount,
    int FollowingCount,
    bool IsFollowedByMe
);
