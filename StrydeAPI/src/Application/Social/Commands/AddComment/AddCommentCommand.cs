using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;

namespace Stryde.Application.Social.Commands.AddComment;

public record AddCommentCommand : IRequest<int>
{
    public int PostId { get; init; }
    public required string Content { get; init; }

    /// <summary>Parent comment ID for replies; null for top-level comments.</summary>
    public int? ParentCommentId { get; init; }
}

public class AddCommentCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<AddCommentCommand, int>
{
    public async Task<int> Handle(AddCommentCommand request, CancellationToken cancellationToken)
    {
        var userId = Guard.Against.NullOrEmpty(user.Id);

        var postExists = await context.ActivityPosts
            .AnyAsync(p => p.Id == request.PostId, cancellationToken);

        if (!postExists)
            throw new NotFoundException(nameof(ActivityPost), request.PostId.ToString());

        // Validate parent comment belongs to same post
        if (request.ParentCommentId.HasValue)
        {
            var parentExists = await context.PostComments
                .AnyAsync(c => c.Id == request.ParentCommentId.Value && c.PostId == request.PostId,
                    cancellationToken);
            if (!parentExists)
                throw new NotFoundException(nameof(PostComment), request.ParentCommentId.Value.ToString());
        }

        var comment = new PostComment
        {
            UserId = userId,
            PostId = request.PostId,
            Content = request.Content,
            ParentCommentId = request.ParentCommentId,
        };

        context.PostComments.Add(comment);
        await context.SaveChangesAsync(cancellationToken);
        return comment.Id;
    }
}
