using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;
using Stryde.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Web.Endpoints;

/// <summary>
/// Direct messaging endpoints. Conversations are derived pairs; no separate Conversation entity.
/// </summary>
public class Messages : EndpointGroupBase
{
    public override void Map(RouteGroupBuilder group)
    {
        group.MapGet("/conversations", GetConversations).RequireAuthorization();
        group.MapPost("/conversations", StartConversation).RequireAuthorization();
        group.MapGet("/conversations/{id:int}", GetMessages).RequireAuthorization();
        group.MapPost("/conversations/{id:int}", SendMessage).RequireAuthorization();
        group.MapPost("/conversations/{id:int}/read", MarkRead).RequireAuthorization();
    }

    // GET /api/messages/conversations  — list conversations with last message preview
    private static async Task<IResult> GetConversations(
        HttpContext ctx,
        IApplicationDbContext db,
        IUserLookupService lookup,
        UserManager<ApplicationUser> userManager)
    {
        var me = (await userManager.GetUserAsync(ctx.User))?.Id;
        if (me is null) return Results.Unauthorized();

        // All messages I sent or received
        var messages = await db.DirectMessages
            .Where(m => m.SenderId == me || m.RecipientId == me)
            .OrderByDescending(m => m.SentAt)
            .ToListAsync();

        // Group by conversation partner
        var grouped = messages
            .GroupBy(m => m.SenderId == me ? m.RecipientId : m.SenderId)
            .Select(g => new
            {
                OtherUserId = g.Key,
                LastMessage = g.First(),
                UnreadCount = g.Count(m => m.RecipientId == me && !m.IsRead),
                // Stable conversation ID: hash of sorted user pair
                ConversationId = ConversationId(me, g.Key),
            })
            .OrderByDescending(c => c.LastMessage.SentAt)
            .ToList();

        var names = await lookup.GetDisplayNamesAsync(grouped.Select(c => c.OtherUserId));

        var result = grouped.Select(c => new
        {
            conversationId = c.ConversationId,
            otherUserId = c.OtherUserId,
            otherUserDisplayName = names.GetValueOrDefault(c.OtherUserId, c.OtherUserId),
            lastMessage = c.LastMessage.Content,
            lastMessageAt = c.LastMessage.SentAt,
            unreadCount = c.UnreadCount,
        });

        return Results.Ok(result);
    }

    // POST /api/messages/conversations  — start new conversation
    private static async Task<IResult> StartConversation(
        HttpContext ctx,
        IApplicationDbContext db,
        UserManager<ApplicationUser> userManager,
        [FromBody] StartConversationRequest body)
    {
        var me = (await userManager.GetUserAsync(ctx.User))?.Id;
        if (me is null) return Results.Unauthorized();
        if (me == body.RecipientId) return Results.BadRequest("Cannot message yourself.");

        var msg = new DirectMessage
        {
            SenderId = me,
            RecipientId = body.RecipientId,
            Content = body.Content.Trim(),
        };
        db.DirectMessages.Add(msg);
        await db.SaveChangesAsync(CancellationToken.None);

        return Results.Created($"/api/messages/conversations/{ConversationId(me, body.RecipientId)}",
            new { conversationId = ConversationId(me, body.RecipientId), message = ToDto(msg, me) });
    }

    // GET /api/messages/conversations/{id}  — paginated message history
    private static async Task<IResult> GetMessages(
        HttpContext ctx,
        IApplicationDbContext db,
        UserManager<ApplicationUser> userManager,
        int id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 30)
    {
        var me = (await userManager.GetUserAsync(ctx.User))?.Id;
        if (me is null) return Results.Unauthorized();

        // Find the other participant by matching conversation id against all my partners
        var partners = await db.DirectMessages
            .Where(m => m.SenderId == me || m.RecipientId == me)
            .Select(m => m.SenderId == me ? m.RecipientId : m.SenderId)
            .Distinct()
            .ToListAsync();

        var otherId = partners.FirstOrDefault(p => ConversationId(me, p) == id);
        if (otherId is null) return Results.NotFound();

        var total = await db.DirectMessages
            .Where(m => (m.SenderId == me && m.RecipientId == otherId) ||
                        (m.SenderId == otherId && m.RecipientId == me))
            .CountAsync();

        var messages = await db.DirectMessages
            .Where(m => (m.SenderId == me && m.RecipientId == otherId) ||
                        (m.SenderId == otherId && m.RecipientId == me))
            .OrderByDescending(m => m.SentAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return Results.Ok(new
        {
            messages = messages.Select(m => ToDto(m, me)),
            page,
            hasNextPage = page * pageSize < total,
        });
    }

    // POST /api/messages/conversations/{id}  — send a message in conversation
    private static async Task<IResult> SendMessage(
        HttpContext ctx,
        IApplicationDbContext db,
        UserManager<ApplicationUser> userManager,
        int id,
        [FromBody] SendMessageRequest body)
    {
        var me = (await userManager.GetUserAsync(ctx.User))?.Id;
        if (me is null) return Results.Unauthorized();

        var partners = await db.DirectMessages
            .Where(m => m.SenderId == me || m.RecipientId == me)
            .Select(m => m.SenderId == me ? m.RecipientId : m.SenderId)
            .Distinct()
            .ToListAsync();

        var otherId = partners.FirstOrDefault(p => ConversationId(me, p) == id);
        if (otherId is null) return Results.NotFound();

        var msg = new DirectMessage
        {
            SenderId = me,
            RecipientId = otherId,
            Content = body.Content.Trim(),
        };
        db.DirectMessages.Add(msg);
        await db.SaveChangesAsync(CancellationToken.None);

        return Results.Ok(ToDto(msg, me));
    }

    // POST /api/messages/conversations/{id}/read  — mark all incoming as read
    private static async Task<IResult> MarkRead(
        HttpContext ctx,
        IApplicationDbContext db,
        UserManager<ApplicationUser> userManager,
        int id)
    {
        var me = (await userManager.GetUserAsync(ctx.User))?.Id;
        if (me is null) return Results.Unauthorized();

        var partners = await db.DirectMessages
            .Where(m => m.SenderId == me || m.RecipientId == me)
            .Select(m => m.SenderId == me ? m.RecipientId : m.SenderId)
            .Distinct()
            .ToListAsync();

        var otherId = partners.FirstOrDefault(p => ConversationId(me, p) == id);
        if (otherId is null) return Results.Ok();

        var unread = await db.DirectMessages
            .Where(m => m.SenderId == otherId && m.RecipientId == me && !m.IsRead)
            .ToListAsync();

        foreach (var m in unread) m.IsRead = true;
        if (unread.Count > 0) await db.SaveChangesAsync(CancellationToken.None);

        return Results.Ok();
    }


    private static int ConversationId(string a, string b)
    {
        var pair = string.CompareOrdinal(a, b) < 0 ? $"{a}|{b}" : $"{b}|{a}";
        var hash = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(pair));
        return Math.Abs(BitConverter.ToInt32(hash, 0));
    }

    private static object ToDto(DirectMessage m, string myId) => new
    {
        id = m.Id,
        senderId = m.SenderId,
        content = m.Content,
        sentAt = m.SentAt,
        isRead = m.IsRead,
    };
}

public record StartConversationRequest(string RecipientId, string Content);
public record SendMessageRequest(string Content);
