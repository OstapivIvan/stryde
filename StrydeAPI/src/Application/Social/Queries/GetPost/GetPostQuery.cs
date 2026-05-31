using Stryde.Application.Common.Exceptions;
using Stryde.Application.Common.Interfaces;
using Stryde.Application.Social.Dtos;
using Stryde.Domain.Enums;

namespace Stryde.Application.Social.Queries.GetPost;

public record GetPostQuery(int Id) : IRequest<PostDetailVm>;

public record PostDetailVm(
    ActivityPostDto Post,
    IReadOnlyList<CommentDto> TopComments
);

public class GetPostQueryHandler(
    IApplicationDbContext context,
    IUser user,
    IUserLookupService userLookup)
    : IRequestHandler<GetPostQuery, PostDetailVm>
{
    public async Task<PostDetailVm> Handle(GetPostQuery request, CancellationToken cancellationToken)
    {
        var currentUserId = user.Id ?? string.Empty;

        var post = await context.ActivityPosts
            .Where(p => p.Id == request.Id)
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
            .FirstOrDefaultAsync(cancellationToken);

        Guard.Against.NotFound(request.Id, post);

        // Visibility check: private posts only for the owner
        if (post.Visibility == PostVisibility.Private && post.UserId != currentUserId)
            throw new ForbiddenAccessException();

        // Followers-only: check if current user follows the author
        if (post.Visibility == PostVisibility.FollowersOnly && post.UserId != currentUserId)
        {
            var isFollowing = await context.UserFollows
                .AnyAsync(f => f.FollowerId == currentUserId && f.FollowingId == post.UserId,
                    cancellationToken);
            if (!isFollowing) throw new ForbiddenAccessException();
        }

        // Top-level comments (first 20, newest first)
        var rawComments = await context.PostComments
            .Where(c => c.PostId == request.Id && c.ParentCommentId == null)
            .OrderByDescending(c => c.Created)
            .Take(20)
            .Select(c => new { c.Id, c.UserId, c.Content, c.ParentCommentId, c.Created })
            .ToListAsync(cancellationToken);

        // Batch display names
        var allUserIds = rawComments.Select(c => c.UserId).Append(post.UserId).Distinct();
        var names = await userLookup.GetDisplayNamesAsync(allUserIds, cancellationToken);

        var isFollowingAuthor = !string.IsNullOrEmpty(currentUserId) &&
            await context.UserFollows
                .AnyAsync(f => f.FollowerId == currentUserId && f.FollowingId == post.UserId,
                    cancellationToken);

        WorkoutSessionSummaryDto? summary = null;
        if (post.Session is not null)
        {
            dynamic s = post.Session;
            summary = new WorkoutSessionSummaryDto(
                (int)s.Id,
                (string)s.WorkoutType,
                (int)s.DurationMinutes,
                (double?)s.DistanceMeters,
                (int?)s.Rpe,
                (double?)s.SRpe,
                (DateTimeOffset)s.StartTime);
        }

        var postDto = new ActivityPostDto(
            post.Id,
            post.UserId,
            names.GetValueOrDefault(post.UserId, post.UserId),
            post.Caption,
            post.ImageUrls,
            post.WorkoutSessionId,
            summary,
            post.LikeCount,
            post.CommentCount,
            post.IsLikedByMe,
            isFollowingAuthor,
            post.Visibility.ToString(),
            post.Created);

        var comments = rawComments.Select(c => new CommentDto(
            c.Id,
            c.UserId,
            names.GetValueOrDefault(c.UserId, c.UserId),
            c.Content,
            c.ParentCommentId,
            c.Created)).ToList();

        return new PostDetailVm(postDto, comments);
    }
}
