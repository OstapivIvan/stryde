using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;
using Stryde.Domain.Enums;

namespace Stryde.Application.Social.Commands.CreatePost;

public record CreatePostCommand : IRequest<int>
{
    public int? WorkoutSessionId { get; init; }
    public string? Caption { get; init; }

    /// <summary>JSON-serialised list of image URLs (optional, mobile upload).</summary>
    public string? ImageUrls { get; init; }

    public PostVisibility Visibility { get; init; } = PostVisibility.Public;
}

public class CreatePostCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<CreatePostCommand, int>
{
    public async Task<int> Handle(CreatePostCommand request, CancellationToken cancellationToken)
    {
        var userId = Guard.Against.NullOrEmpty(user.Id);

        // Verify the linked session belongs to the current user
        if (request.WorkoutSessionId.HasValue)
        {
            var session = await context.WorkoutSessions
                .FirstOrDefaultAsync(
                    s => s.Id == request.WorkoutSessionId.Value && s.UserId == userId,
                    cancellationToken);
            Guard.Against.NotFound(request.WorkoutSessionId.Value, session);
        }

        var post = new ActivityPost
        {
            UserId = userId,
            WorkoutSessionId = request.WorkoutSessionId,
            Caption = request.Caption,
            ImageUrls = request.ImageUrls,
            Visibility = request.Visibility,
        };

        context.ActivityPosts.Add(post);
        await context.SaveChangesAsync(cancellationToken);
        return post.Id;
    }
}
