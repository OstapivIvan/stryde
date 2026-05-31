using Stryde.Application.Common.Exceptions;
using Stryde.Application.Common.Interfaces;

namespace Stryde.Application.Social.Commands.DeleteComment;

public record DeleteCommentCommand(int CommentId) : IRequest;

public class DeleteCommentCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<DeleteCommentCommand>
{
    public async Task Handle(DeleteCommentCommand request, CancellationToken cancellationToken)
    {
        var userId = Guard.Against.NullOrEmpty(user.Id);

        // Authors can delete their own comments; post owners can delete any comment
        var comment = await context.PostComments
            .Include(c => c.Post)
            .FirstOrDefaultAsync(c => c.Id == request.CommentId, cancellationToken);

        Guard.Against.NotFound(request.CommentId, comment);

        var isCommentOwner = comment.UserId == userId;
        var isPostOwner = comment.Post.UserId == userId;

        if (!isCommentOwner && !isPostOwner)
            throw new ForbiddenAccessException();

        context.PostComments.Remove(comment);
        await context.SaveChangesAsync(cancellationToken);
    }
}
