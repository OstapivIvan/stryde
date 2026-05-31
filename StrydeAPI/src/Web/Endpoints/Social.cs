using Stryde.Application.Common.Interfaces;
using Stryde.Application.Social.Commands.AddComment;
using Stryde.Application.Social.Commands.CreatePost;
using Stryde.Application.Social.Commands.DeleteComment;
using Stryde.Application.Social.Commands.DeletePost;
using Stryde.Application.Social.Commands.ToggleFollow;
using Stryde.Application.Social.Commands.ToggleLike;
using Stryde.Application.Social.Queries.GetFeed;
using Stryde.Application.Social.Queries.GetPost;
using Stryde.Application.Social.Queries.GetPostComments;
using Stryde.Application.Social.Queries.GetSocialProfile;
using Stryde.Application.Social.Queries.GetUserPosts;
using Stryde.Domain.Enums;
using Stryde.Infrastructure.Identity;
using Stryde.Web.Infrastructure;
using MediatR;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Web.Endpoints;

/// <summary>
/// Social network endpoints — activity feed, posts, likes, comments, follows.
/// All routes require authentication. The current user's identity is resolved
/// from the JWT/cookie; no user-id path parameter is needed for self-actions.
/// </summary>
public class Social : EndpointGroupBase
{
    public override void Map(RouteGroupBuilder group)
    {
        // Feed
        group.MapGet("/feed", GetFeed)
            .RequireAuthorization()
            .WithSummary("Get social activity feed")
            .WithDescription("Returns paginated posts from followed athletes and self, newest first.");

        // Posts
        group.MapGet("/posts/{id:int}", GetPost)
            .RequireAuthorization()
            .WithSummary("Get a single post with top comments");

        group.MapPost("/posts", CreatePost)
            .RequireAuthorization()
            .WithSummary("Share a new activity post");

        group.MapDelete("/posts/{id:int}", DeletePost)
            .RequireAuthorization()
            .WithSummary("Delete own post");

        // Likes
        group.MapPost("/posts/{id:int}/like", ToggleLike)
            .RequireAuthorization()
            .WithSummary("Like or unlike a post (toggle)");

        // Comments
        group.MapGet("/posts/{id:int}/comments", GetComments)
            .RequireAuthorization()
            .WithSummary("Get paginated comments on a post");

        group.MapPost("/posts/{id:int}/comments", AddComment)
            .RequireAuthorization()
            .WithSummary("Add a comment to a post");

        group.MapDelete("/posts/{postId:int}/comments/{commentId:int}", DeleteComment)
            .RequireAuthorization()
            .WithSummary("Delete a comment (comment owner or post owner)");

        // User profiles & following
        group.MapGet("/users/{userId}/profile", GetProfile)
            .RequireAuthorization()
            .WithSummary("Get a user's social profile (follower counts, post count)");

        group.MapGet("/users/{userId}/posts", GetUserPosts)
            .RequireAuthorization()
            .WithSummary("Get posts by a specific user");

        group.MapPost("/users/{userId}/follow", ToggleFollow)
            .RequireAuthorization()
            .WithSummary("Follow or unfollow a user (toggle)");

        // Notifications
        group.MapGet("/notifications", GetNotifications)
            .RequireAuthorization()
            .WithSummary("Get notifications for the current user");

        group.MapPost("/notifications/read", MarkNotificationsRead)
            .RequireAuthorization()
            .WithSummary("Mark all notifications as read");
    }


    private static async Task<IResult> GetFeed(
        ISender sender,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var result = await sender.Send(new GetFeedQuery { Page = page, PageSize = pageSize });
        return Results.Ok(result);
    }


    private static async Task<IResult> GetPost(ISender sender, int id)
    {
        var result = await sender.Send(new GetPostQuery(id));
        return Results.Ok(result);
    }

    private static async Task<IResult> CreatePost(ISender sender, CreatePostCommand command)
    {
        var id = await sender.Send(command);
        return Results.Created($"/api/social/posts/{id}", new { id });
    }

    private static async Task<IResult> DeletePost(ISender sender, int id)
    {
        await sender.Send(new DeletePostCommand(id));
        return Results.NoContent();
    }


    private static async Task<IResult> ToggleLike(ISender sender, int id)
    {
        var liked = await sender.Send(new ToggleLikeCommand(id));
        return Results.Ok(new { liked });
    }


    private static async Task<IResult> GetComments(
        ISender sender,
        int id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 30,
        [FromQuery] int? parentCommentId = null)
    {
        var result = await sender.Send(new GetPostCommentsQuery
        {
            PostId = id,
            Page = page,
            PageSize = pageSize,
            ParentCommentId = parentCommentId,
        });
        return Results.Ok(result);
    }

    private static async Task<IResult> AddComment(
        ISender sender,
        int id,
        AddCommentRequest body)
    {
        var commentId = await sender.Send(new AddCommentCommand
        {
            PostId = id,
            Content = body.Content,
            ParentCommentId = body.ParentCommentId,
        });
        return Results.Created($"/api/social/posts/{id}/comments/{commentId}", new { id = commentId });
    }

    private static async Task<IResult> DeleteComment(ISender sender, int postId, int commentId)
    {
        await sender.Send(new DeleteCommentCommand(commentId));
        return Results.NoContent();
    }


    private static async Task<IResult> GetProfile(ISender sender, string userId)
    {
        var result = await sender.Send(new GetSocialProfileQuery(userId));
        return Results.Ok(result);
    }

    private static async Task<IResult> GetUserPosts(
        ISender sender,
        string userId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var result = await sender.Send(new GetUserPostsQuery
        {
            TargetUserId = userId,
            Page = page,
            PageSize = pageSize,
        });
        return Results.Ok(result);
    }

    private static async Task<IResult> ToggleFollow(ISender sender, string userId)
    {
        var following = await sender.Send(new ToggleFollowCommand(userId));
        return Results.Ok(new { following });
    }


    private static async Task<IResult> GetNotifications(
        HttpContext ctx,
        IApplicationDbContext db,
        UserManager<ApplicationUser> userManager)
    {
        var me = (await userManager.GetUserAsync(ctx.User))?.Id;
        if (me is null) return Results.Unauthorized();

        var notifications = await db.SocialNotifications
            .Where(n => n.RecipientId == me)
            .OrderByDescending(n => n.CreatedAt)
            .Take(50)
            .Select(n => new
            {
                id = n.Id,
                type = n.Type,
                message = n.Message,
                isRead = n.IsRead,
                createdAt = n.CreatedAt,
                relatedEntityId = n.RelatedEntityId,
            })
            .ToListAsync();

        return Results.Ok(notifications);
    }

    private static async Task<IResult> MarkNotificationsRead(
        HttpContext ctx,
        IApplicationDbContext db,
        UserManager<ApplicationUser> userManager)
    {
        var me = (await userManager.GetUserAsync(ctx.User))?.Id;
        if (me is null) return Results.Unauthorized();

        var unread = await db.SocialNotifications
            .Where(n => n.RecipientId == me && !n.IsRead)
            .ToListAsync();

        foreach (var n in unread) n.IsRead = true;
        if (unread.Count > 0) await db.SaveChangesAsync(CancellationToken.None);

        return Results.Ok();
    }


    private record AddCommentRequest(string Content, int? ParentCommentId = null);
}
