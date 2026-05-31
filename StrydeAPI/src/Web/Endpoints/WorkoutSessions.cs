using Stryde.Application.Common.Interfaces;
using Stryde.Application.WorkoutSessions.Commands.CreateWorkoutSession;

using Stryde.Application.WorkoutSessions.Commands.DeleteWorkoutSession;
using Stryde.Application.WorkoutSessions.Commands.ReportRpe;
using Stryde.Application.WorkoutSessions.Commands.UpdateWorkoutSession;
using Stryde.Application.WorkoutSessions.Queries.GetSessionInsights;
using Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessionById;
using Stryde.Application.WorkoutSessions.Queries.GetWorkoutSessions;
using Stryde.Domain.Enums;
using Stryde.Web.Infrastructure;
using MediatR;
using Microsoft.AspNetCore.Mvc;

namespace Stryde.Web.Endpoints;

public class WorkoutSessions : EndpointGroupBase
{
    public override string? GroupName => "workout-sessions";

    public override void Map(RouteGroupBuilder group)
    {
        group.MapGet("/", GetWorkoutSessions).RequireAuthorization();
        group.MapGet("/{id:int}", GetWorkoutSessionById).RequireAuthorization();
        group.MapGet("/{id:int}/insights", GetSessionInsights).RequireAuthorization();
        group.MapPost("/", CreateWorkoutSession).RequireAuthorization();
        group.MapPost("/parse-file", ParseFile)
            .RequireAuthorization()
            .DisableAntiforgery()
            .WithSummary("Parse a GPX, TCX or FIT file and return pre-filled session fields")
            .WithDescription(
                "Does NOT create a session. Returns the parsed activity data so the client " +
                "can pre-fill the session form. The user reviews/edits the values and " +
                "submits normally via POST /workout-sessions.");
        group.MapPost("/{id:int}/report-rpe", ReportRpe).RequireAuthorization();
        group.MapPut("/{id:int}", UpdateWorkoutSession).RequireAuthorization();
        group.MapDelete("/{id:int}", DeleteWorkoutSession).RequireAuthorization();
    }

    private static async Task<IResult> GetWorkoutSessions(
        ISender sender,
        [FromQuery] WorkoutType? workoutType,
        [FromQuery] SessionStatus? status,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromQuery] int? workoutId)
    {
        var result = await sender.Send(new GetWorkoutSessionsQuery
        {
            WorkoutType = workoutType,
            Status = status,
            FromDate = from,
            ToDate = to,
            WorkoutId = workoutId
        });
        return Results.Ok(result);
    }

    private static async Task<IResult> GetWorkoutSessionById(ISender sender, int id)
    {
        var result = await sender.Send(new GetWorkoutSessionByIdQuery(id));
        return Results.Ok(result);
    }

    private static async Task<IResult> GetSessionInsights(ISender sender, int id)
    {
        var result = await sender.Send(new GetSessionInsightsQuery(id));
        return Results.Ok(result);
    }

    private static async Task<IResult> CreateWorkoutSession(ISender sender, CreateWorkoutSessionCommand command)
    {
        var id = await sender.Send(command);
        return Results.Created($"/api/workout-sessions/{id}", new { id });
    }

    private static async Task<IResult> UpdateWorkoutSession(ISender sender, int id, UpdateWorkoutSessionCommand command)
    {
        if (id != command.Id) return Results.BadRequest();
        await sender.Send(command);
        return Results.NoContent();
    }

    private static async Task<IResult> ReportRpe(ISender sender, int id, ReportRpeRequest request)
    {
        await sender.Send(new ReportRpeCommand(id, request.Rpe));
        return Results.Ok(new { sessionId = id, rpe = request.Rpe });
    }

    private static async Task<IResult> DeleteWorkoutSession(ISender sender, int id)
    {
        await sender.Send(new DeleteWorkoutSessionCommand(id));
        return Results.NoContent();
    }

    /// <summary>
    /// Parse a GPX / TCX / FIT file and return pre-filled session fields.
    /// Does NOT create a session — the client shows these values in the form
    /// so the user can review / edit before submitting.
    /// </summary>
    private static async Task<IResult> ParseFile(
        IFormFile file,
        IGpxImportService gpxService,
        IUser user)
    {
        if (file is null || file.Length == 0)
            return Results.BadRequest(new { error = "File is empty." });

        if (file.Length > 50 * 1024 * 1024)
            return Results.BadRequest(new { error = "File exceeds the 50 MB limit." });

        var ext = Path.GetExtension(file.FileName).TrimStart('.').ToLowerInvariant();
        if (ext is not ("gpx" or "tcx" or "fit"))
            return Results.BadRequest(new { error = $"Unsupported file type '.{ext}'. Allowed: .gpx, .tcx, .fit" });

        await using var stream = file.OpenReadStream();

        var parsed = gpxService.ParseActivityFile(user.Id!, stream, file.FileName);

        if (parsed is null)
            return Results.UnprocessableEntity(new
            {
                error = "Could not parse the activity file. " +
                        "Make sure it is a valid GPX, TCX, or FIT file with track data."
            });

        // Return only what the form needs — no session is created here
        return Results.Ok(new
        {
            workoutType     = (int)parsed.WorkoutType,
            durationMinutes = parsed.DurationMinutes,
            startTime       = parsed.StartTime,
            distanceMeters  = parsed.DistanceMeters,
            avgHeartRate    = parsed.AverageHeartRate,
            peakHeartRate   = parsed.PeakHeartRate,
            minHeartRate    = parsed.MinHeartRate,
            timeAbove85Pct  = parsed.TimeAbove85PercentHRmaxMinutes,
            hasRoute        = parsed.RouteJson is not null,
            routeJson       = parsed.RouteJson,
            format          = ext,
        });
    }
}

public record ReportRpeRequest(int Rpe);
