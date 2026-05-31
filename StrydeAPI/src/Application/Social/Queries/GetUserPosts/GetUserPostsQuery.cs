using Stryde.Application.Common.Interfaces;
using Stryde.Application.Social.Dtos;
using Stryde.Application.Social.Queries.GetFeed;
using Stryde.Domain.Enums;

namespace Stryde.Application.Social.Queries.GetUserPosts;

public record GetUserPostsQuery : IRequest<FeedVm>
{
    public required string TargetUserId { get; init; }
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;
}

public class GetUserPostsQueryHandler(
    IApplicationDbContext context,
    IUser user,
    IUserLookupService userLookup)
    : IRequestHandler<GetUserPostsQuery, FeedVm>
{
    public async Task<FeedVm> Handle(GetUserPostsQuery request, CancellationToken cancellationToken)
    {
        var currentUserId = user.Id ?? string.Empty;
        var isMe = currentUserId == request.TargetUserId;
        var pageSize = Math.Clamp(request.PageSize, 1, 50);
        var page = Math.Max(1, request.Page);

        var isFollowing = !isMe && !string.IsNullOrEmpty(currentUserId) &&
            await context.UserFollows
                .AnyAsync(f => f.FollowerId == currentUserId && f.FollowingId == request.TargetUserId,
                    cancellationToken);

        // Visibility filter based on relationship
        var baseQuery = context.ActivityPosts
            .Where(p => p.UserId == request.TargetUserId &&
                (isMe
                    || p.Visibility == PostVisibility.Public
                    || (isFollowing && p.Visibility == PostVisibility.FollowersOnly)))
            .OrderByDescending(p => p.Created);

        var total = await baseQuery.CountAsync(cancellationToken);

        var rawPosts = await baseQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new
            {
                p.Id,
                p.UserId,
                p.Caption,
                p.ImageUrls,
                p.WorkoutSessionId,
                p.Visibility,
                p.Created,
                LikeCount = p.Likes.Count,
                CommentCount = p.Comments.Count,
                IsLikedByMe = p.Likes.Any(l => l.UserId == currentUserId),
                Session = p.WorkoutSession == null
                    ? (object?)null
                    : new
                    {
                        p.WorkoutSession.Id,
                        WorkoutType = p.WorkoutSession.WorkoutType.ToString(),
                        p.WorkoutSession.DurationMinutes,
                        p.WorkoutSession.DistanceMeters,
                        p.WorkoutSession.Rpe,
                        p.WorkoutSession.SRpe,
                        p.WorkoutSession.StartTime,
                    },
            })
            .ToListAsync(cancellationToken);

        var names = await userLookup.GetDisplayNamesAsync(
            rawPosts.Select(p => p.UserId).Distinct(), cancellationToken);

        var posts = rawPosts.Select(p =>
        {
            WorkoutSessionSummaryDto? summary = null;
            if (p.Session is not null)
            {
                dynamic s = p.Session;
                summary = new WorkoutSessionSummaryDto(
                    (int)s.Id, (string)s.WorkoutType, (int)s.DurationMinutes,
                    (double?)s.DistanceMeters, (int?)s.Rpe, (double?)s.SRpe, (DateTimeOffset)s.StartTime);
            }

            return new ActivityPostDto(
                p.Id,
                p.UserId,
                names.GetValueOrDefault(p.UserId, p.UserId),
                p.Caption,
                p.ImageUrls,
                p.WorkoutSessionId,
                summary,
                p.LikeCount,
                p.CommentCount,
                p.IsLikedByMe,
                isFollowing,
                p.Visibility.ToString(),
                p.Created);
        }).ToList();

        return new FeedVm(posts, total, page, pageSize, total > page * pageSize);
    }
}
