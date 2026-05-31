namespace Stryde.Application.Social.Dtos;

public record CommentDto(
    int Id,
    string UserId,
    string UserDisplayName,
    string Content,
    int? ParentCommentId,
    DateTimeOffset CreatedAt
);
