using Stryde.Application.Common.Interfaces;
using Stryde.Infrastructure.Identity;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace Stryde.Web.Endpoints;

public class Users : EndpointGroupBase
{
    public override string? GroupName => "auth";

    public override void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.MapGet(GetMe, "me").RequireAuthorization();
        groupBuilder.MapPost(Logout, "logout").RequireAuthorization();
        groupBuilder.MapPost(SetupProfile, "profile").RequireAuthorization();
    }

    [EndpointName(nameof(GetMe))]
    [EndpointSummary("Get current user info")]
    [EndpointDescription("Returns the authenticated user's ID, email and display name.")]
    public async Task<Results<Ok<MeResponse>, UnauthorizedHttpResult>> GetMe(
        HttpContext ctx,
        UserManager<ApplicationUser> userManager,
        IUserLookupService userLookup,
        CancellationToken ct)
    {
        var user = await userManager.GetUserAsync(ctx.User);
        if (user is null) return TypedResults.Unauthorized();
        var displayName = await userLookup.GetDisplayNameAsync(user.Id, ct);
        return TypedResults.Ok(new MeResponse(user.Id, user.Email ?? "", displayName));
    }

    [EndpointName(nameof(Logout))]
    [EndpointSummary("Log out")]
    [EndpointDescription("Logs out the current user by clearing the authentication cookie.")]
    public async Task<Results<Ok, UnauthorizedHttpResult>> Logout(
        SignInManager<ApplicationUser> signInManager,
        [FromBody] object empty)
    {
        if (empty != null)
        {
            await signInManager.SignOutAsync();
            return TypedResults.Ok();
        }
        return TypedResults.Unauthorized();
    }

    [EndpointName(nameof(SetupProfile))]
    [EndpointSummary("Set display name")]
    [EndpointDescription("Updates the authenticated user's display name used in social features.")]
    public async Task<Results<Ok, UnauthorizedHttpResult>> SetupProfile(
        [FromBody] SetupProfileRequest request,
        HttpContext ctx,
        UserManager<ApplicationUser> userManager)
    {
        var user = await userManager.GetUserAsync(ctx.User);
        if (user is null) return TypedResults.Unauthorized();

        if (!string.IsNullOrWhiteSpace(request.DisplayName))
        {
            user.DisplayName = request.DisplayName.Trim();
            await userManager.UpdateAsync(user);
        }

        return TypedResults.Ok();
    }
}

public record SetupProfileRequest(string DisplayName);
public record MeResponse(string UserId, string Email, string DisplayName);
