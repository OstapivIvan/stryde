using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;

namespace Stryde.Application.Social.Commands.DeletePost;

public record DeletePostCommand(int Id) : IRequest;

public class DeletePostCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<DeletePostCommand>
{
    public async Task Handle(DeletePostCommand request, CancellationToken cancellationToken)
    {
        var userId = Guard.Against.NullOrEmpty(user.Id);

        var post = await context.ActivityPosts
            .FirstOrDefaultAsync(p => p.Id == request.Id && p.UserId == userId, cancellationToken);

        Guard.Against.NotFound(request.Id, post);

        context.ActivityPosts.Remove(post);
        await context.SaveChangesAsync(cancellationToken);
    }
}
