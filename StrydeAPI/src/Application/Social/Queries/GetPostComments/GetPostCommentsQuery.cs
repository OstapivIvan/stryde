using Stryde.Application.Common.Interfaces;
using Stryde.Application.Social.Dtos;

namespace Stryde.Application.Social.Queries.GetPostComments;

public record GetPostCommentsQuery : IRequest<CommentsVm>
{
    public int PostId { get; init; }
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 30;

    /// <summary>If set, return replies to this parent comment instead of top-level comments.</summary>
    public int? ParentCommentId { get; init; }
}

public record CommentsVm(
    IReadOnlyList<CommentDto> Comments,
    int TotalCount,
    bool HasNextPage
);

public class GetPostCommentsQueryHandler(
    IApplicationDbContext context,
    IUserLookupService userLookup)
    : IRequestHandler<GetPostCommentsQuery, CommentsVm>
{
    public async Task<CommentsVm> Handle(GetPostCommentsQuery request, CancellationToken cancellationToken)
    {
        var pageSize = Math.Clamp(request.PageSize, 1, 100);
        var page = Math.Max(1, request.Page);

        var baseQuery = context.PostComments
            .Where(c => c.PostId == request.PostId &&
                        c.ParentCommentId == request.ParentCommentId)
            .OrderByDescending(c => c.Created);

        var total = await baseQuery.CountAsync(cancellationToken);

        var raw = await baseQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new { c.Id, c.UserId, c.Content, c.ParentCommentId, c.Created })
            .ToListAsync(cancellationToken);

        var names = await userLookup.GetDisplayNamesAsync(
            raw.Select(c => c.UserId).Distinct(), cancellationToken);

        var dtos = raw.Select(c => new CommentDto(
            c.Id,
            c.UserId,
            names.GetValueOrDefault(c.UserId, c.UserId),
            c.Content,
            c.ParentCommentId,
            c.Created)).ToList();

        return new CommentsVm(dtos, total, total > page * pageSize);
    }
}
