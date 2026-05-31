using Stryde.Application.Common.Interfaces;
using Stryde.Application.Social.Dtos;
using Stryde.Domain.Enums;

namespace Stryde.Application.Social.Queries.GetFeed;

public record GetFeedQuery : IRequest<FeedVm>
{
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;
}

public record FeedVm(
    IReadOnlyList<ActivityPostDto> Posts,
    int TotalCount,
    int Page,
    int PageSize,
    bool HasNextPage
);

public class GetFeedQueryHandler(
    IApplicationDbContext context,
    IUser user,
    IUserLookupService userLookup)
    : IRequestHandler<GetFeedQuery, FeedVm>
{
    public async Task<FeedVm> Handle(GetFeedQuery request, CancellationToken cancellationToken)
    {
        var currentUserId = Guard.Against.NullOrEmpty(user.Id);
        var pageSize = Math.Clamp(request.PageSize, 1, 50);
        var page = Math.Max(1, request.Page);

        // IDs of users the current user follows
        var followingIds = await context.UserFollows
            .Where(f => f.FollowerId == currentUserId)
            .Select(f => f.FollowingId)
            .ToListAsync(cancellationToken);

        // Feed = own posts ∪ followed users' non-private posts
        var baseQuery = context.ActivityPosts
            .Where(p =>
                p.UserId == currentUserId ||
                (followingIds.Contains(p.UserId) && p.Visibility != PostVisibility.Private))
            .OrderByDescending(p => p.Created);

        var totalCount = await baseQuery.CountAsync(cancellationToken);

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
                IsFollowingAuthor = followingIds.Contains(p.UserId),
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

        // Batch-resolve display names (single round-trip via UserManager)
        var userIds = rawPosts.Select(p => p.UserId).Distinct();
        var names = await userLookup.GetDisplayNamesAsync(userIds, cancellationToken);

        var posts = rawPosts.Select(p =>
        {
            WorkoutSessionSummaryDto? summary = null;
            if (p.Session is not null)
            {
                dynamic s = p.Session;
                summary = new WorkoutSessionSummaryDto(
                    (int)s.Id,
                    (string)s.WorkoutType,
                    (int)s.DurationMinutes,
                    (double?)s.DistanceMeters,
                    (int?)s.Rpe,
                    (double?)s.SRpe,
                    (DateTimeOffset)s.StartTime);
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
                p.IsFollowingAuthor,
                p.Visibility.ToString(),
                p.Created);
        }).ToList();

        return new FeedVm(posts, totalCount, page, pageSize,
            totalCount > page * pageSize);
    }
}
