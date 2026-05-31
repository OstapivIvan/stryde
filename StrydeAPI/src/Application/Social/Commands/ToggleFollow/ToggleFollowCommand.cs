using Stryde.Application.Common.Exceptions;
using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;
using FluentValidation.Results;

namespace Stryde.Application.Social.Commands.ToggleFollow;

/// <summary>
/// Follows or unfollows a user.
/// Returns <c>true</c> if now following, <c>false</c> if unfollowed.
/// </summary>
public record ToggleFollowCommand(string TargetUserId) : IRequest<bool>;

public class ToggleFollowCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<ToggleFollowCommand, bool>
{
    public async Task<bool> Handle(ToggleFollowCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = Guard.Against.NullOrEmpty(user.Id);

        if (currentUserId == request.TargetUserId)
            throw new Common.Exceptions.ValidationException(
                [new ValidationFailure("targetUserId", "Cannot follow yourself.")]);

        var existing = await context.UserFollows
            .FindAsync(new object[] { currentUserId, request.TargetUserId }, cancellationToken);

        if (existing is not null)
        {
            context.UserFollows.Remove(existing);
            await context.SaveChangesAsync(cancellationToken);
            return false; // unfollowed
        }

        context.UserFollows.Add(new UserFollow
        {
            FollowerId = currentUserId,
            FollowingId = request.TargetUserId,
            FollowedAt = DateTimeOffset.UtcNow,
        });
        await context.SaveChangesAsync(cancellationToken);
        return true; // now following
    }
}
