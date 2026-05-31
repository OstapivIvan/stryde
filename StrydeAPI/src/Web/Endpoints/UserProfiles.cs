using Stryde.Application.UserProfiles.Commands.UpsertUserProfile;
using Stryde.Application.UserProfiles.Queries.GetUserProfile;
using Stryde.Web.Infrastructure;
using MediatR;

namespace Stryde.Web.Endpoints;

public class UserProfiles : EndpointGroupBase
{
    public override string? GroupName => "user-profiles";

    public override void Map(RouteGroupBuilder group)
    {
        group.MapGet("/", GetUserProfile).RequireAuthorization();
        group.MapPut("/", UpsertUserProfile).RequireAuthorization();
    }

    private static async Task<IResult> GetUserProfile(ISender sender)
    {
        var result = await sender.Send(new GetUserProfileQuery());
        return result is null ? Results.NotFound() : Results.Ok(result);
    }

    private static async Task<IResult> UpsertUserProfile(ISender sender, UpsertUserProfileCommand command)
    {
        await sender.Send(command);
        return Results.NoContent();
    }
}
