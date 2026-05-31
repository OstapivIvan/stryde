using Stryde.Application.Analytics.Queries.GetSrpeAccuracy;
using Stryde.Application.Analytics.Queries.GetSrpeFeedback;
using Stryde.Application.Analytics.Queries.GetTrainingLoadTrend;
using Stryde.Application.Analytics.Queries.GetWorkoutTypeSummary;
using Stryde.Web.Infrastructure;
using MediatR;
using Microsoft.AspNetCore.Mvc;

namespace Stryde.Web.Endpoints;

public class Analytics : EndpointGroupBase
{
    public override void Map(RouteGroupBuilder group)
    {
        group.MapGet("/training-load", GetTrainingLoadTrend).RequireAuthorization();
        group.MapGet("/workout-summary", GetWorkoutTypeSummary).RequireAuthorization();
        group.MapGet("/srpe-accuracy", GetSrpeAccuracy).RequireAuthorization();
        group.MapGet("/srpe-feedback/{userId}", GetSrpeFeedback).RequireAuthorization();
    }

    private static async Task<IResult> GetTrainingLoadTrend(
        ISender sender,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to)
    {
        var result = await sender.Send(new GetTrainingLoadTrendQuery
        {
            From = from ?? DateTimeOffset.UtcNow.AddDays(-28),
            To = to ?? DateTimeOffset.UtcNow
        });
        return Results.Ok(result);
    }

    private static async Task<IResult> GetWorkoutTypeSummary(
        ISender sender,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to)
    {
        var result = await sender.Send(new GetWorkoutTypeSummaryQuery
        {
            From = from ?? DateTimeOffset.UtcNow.AddDays(-30),
            To = to ?? DateTimeOffset.UtcNow
        });
        return Results.Ok(result);
    }

    private static async Task<IResult> GetSrpeAccuracy(
        ISender sender,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to)
    {
        var result = await sender.Send(new GetSrpeAccuracyQuery { From = from, To = to });
        return Results.Ok(result);
    }

    private static async Task<IResult> GetSrpeFeedback(ISender sender, string userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return Results.BadRequest("userId is required.");

        var result = await sender.Send(new GetSrpeFeedbackQuery(userId));
        return Results.Ok(result);
    }
}
