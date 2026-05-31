using Stryde.Application.HeartRateTracking.Commands.RecordHeartRateData;
using Stryde.Web.Infrastructure;
using MediatR;

namespace Stryde.Web.Endpoints;

public class HeartRateData : EndpointGroupBase
{
    public override string? GroupName => "heart-rate-data";

    public override void Map(RouteGroupBuilder group)
    {
        group.MapPost("/", RecordHeartRateData).RequireAuthorization();
    }

    private static async Task<IResult> RecordHeartRateData(ISender sender, RecordHeartRateDataCommand command)
    {
        await sender.Send(command);
        return Results.NoContent();
    }
}
