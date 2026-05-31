using Stryde.Application.Common.Interfaces;
using Stryde.Application.Social.Dtos;
using Stryde.Domain.Enums;

namespace Stryde.Application.Social.Queries.GetSocialProfile;

public record GetSocialProfileQuery(string TargetUserId) : IRequest<SocialProfileVm>;

public record SocialProfileVm(
    UserSummaryDto Profile,
    bool IsMe,
    int PostCount
);

public class GetSocialProfileQueryHandler(
    IApplicationDbContext context,
    IUser user,
    IUserLookupService userLookup)
    : IRequestHandler<GetSocialProfileQuery, SocialProfileVm>
{
    public async Task<SocialProfileVm> Handle(GetSocialProfileQuery request, CancellationToken cancellationToken)
    {
        var currentUserId = user.Id ?? string.Empty;
        var isMe = currentUserId == request.TargetUserId;

        var followerCount = await context.UserFollows
            .CountAsync(f => f.FollowingId == request.TargetUserId, cancellationToken);

        var followingCount = await context.UserFollows
            .CountAsync(f => f.FollowerId == request.TargetUserId, cancellationToken);

        var isFollowedByMe = !isMe && !string.IsNullOrEmpty(currentUserId) &&
            await context.UserFollows
                .AnyAsync(f => f.FollowerId == currentUserId && f.FollowingId == request.TargetUserId,
                    cancellationToken);

        // Public posts count visible to all
        var postCount = await context.ActivityPosts
            .CountAsync(p => p.UserId == request.TargetUserId &&
                (isMe || p.Visibility == PostVisibility.Public ||
                 (isFollowedByMe && p.Visibility == PostVisibility.FollowersOnly)),
                cancellationToken);

        var displayName = await userLookup.GetDisplayNameAsync(request.TargetUserId, cancellationToken);

        var profile = new UserSummaryDto(
            request.TargetUserId,
            displayName,
            followerCount,
            followingCount,
            isFollowedByMe);

        return new SocialProfileVm(profile, isMe, postCount);
    }
}
