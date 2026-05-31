using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;

namespace Stryde.Application.Social.Commands.ToggleLike;

/// <summary>
/// Toggles a like on a post.
/// Returns <c>true</c> if the post is now liked, <c>false</c> if the like was removed.
/// </summary>
public record ToggleLikeCommand(int PostId) : IRequest<bool>;

public class ToggleLikeCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<ToggleLikeCommand, bool>
{
    public async Task<bool> Handle(ToggleLikeCommand request, CancellationToken cancellationToken)
    {
        var userId = Guard.Against.NullOrEmpty(user.Id);

        var postExists = await context.ActivityPosts
            .AnyAsync(p => p.Id == request.PostId, cancellationToken);

        if (!postExists)
            throw new NotFoundException(nameof(ActivityPost), request.PostId.ToString());

        var existing = await context.PostLikes
            .FindAsync(new object[] { userId, request.PostId }, cancellationToken);

        if (existing is not null)
        {
            context.PostLikes.Remove(existing);
            await context.SaveChangesAsync(cancellationToken);
            return false; // unliked
        }

        context.PostLikes.Add(new PostLike
        {
            UserId = userId,
            PostId = request.PostId,
            LikedAt = DateTimeOffset.UtcNow,
        });
        await context.SaveChangesAsync(cancellationToken);
        return true; // liked
    }
}
