using Stryde.Application.Athletes.Commands.TrainSrpeModel;
using Stryde.Application.Athletes.Queries.GetAthleteLoad;
using Stryde.Application.Athletes.Queries.GetAthleteReadiness;
using Stryde.Application.Athletes.Queries.GetAthleteRecommendations;
using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Enums;
using Stryde.Web.Infrastructure;
using MediatR;
using Microsoft.AspNetCore.Mvc;

namespace Stryde.Web.Endpoints;

/// <summary>
/// Athlete intelligence endpoints — ML-driven load, readiness and recommendations.
/// All routes are scoped to the currently authenticated user so there is no
/// athlete-id path parameter; the user identity is resolved from the JWT/cookie.
/// </summary>
public class Athletes : EndpointGroupBase
{
    public override void Map(RouteGroupBuilder group)
    {
        group.MapGet("/load", GetLoad)
            .RequireAuthorization()
            .WithSummary("Get training load prediction and 28-day ATL/CTL/TSB trend")
            .WithDescription(
                "Returns the ML-refined training load for the most recent session plus a " +
                "28-day daily breakdown of Acute Training Load, Chronic Training Load, " +
                "and Training Stress Balance. Falls back to rule-based values when the " +
                "ML service is offline.");

        group.MapGet("/readiness", GetReadiness)
            .RequireAuthorization()
            .WithSummary("Get today's readiness, fatigue and injury risk scores")
            .WithDescription(
                "Predicts the athlete's readiness (0–100), fatigue level (0–100), and " +
                "injury risk proxy (0–100) for the current day. Result is cached per UTC day " +
                "to avoid redundant ML calls. Uses a TSB heuristic when ML is offline.");

        group.MapGet("/recommendations", GetRecommendations)
            .RequireAuthorization()
            .WithSummary("Get personalised workout recommendations for the next session")
            .WithDescription(
                "Returns a ranked list of recommended workout types and intensities based on " +
                "the athlete's current readiness, fatigue, training history, and goal.");

        group.MapPost("/train-srpe-model", TrainSrpeModel)
            .RequireAuthorization()
            .WithSummary("Train sRPE prediction model on your session history")
            .WithDescription(
                "Collects all completed sessions with athlete-reported RPE and sends them " +
                "to the ML service to train LinearRegression, RandomForest, and XGBoost models. " +
                "Returns 5-fold CV metrics (MAE, RMSE, R²) and feature importances. " +
                "Requires at least 5 sessions with reported RPE.");

        group.MapGet("/srpe-feature-importance", GetSrpeFeatureImportance)
            .RequireAuthorization()
            .WithSummary("Get feature importances from the trained sRPE model")
            .WithDescription(
                "Returns which features (HR zones, pace variability, TRIMP methods, etc.) " +
                "most strongly predict the athlete's subjective RPE — key research output.");

        group.MapPost("/import/gpx", ImportGpx)
            .RequireAuthorization()
            .DisableAntiforgery()
            .WithSummary("Import a GPX, TCX, or FIT activity file")
            .WithDescription(
                "Accepts a GPX 1.1, TCX, or binary Garmin FIT file upload, parses heart rate, " +
                "GPS track and elevation data, and creates a WorkoutSession with full sRPE " +
                "calculation. Returns the created session ID. No external API or OAuth required.");
    }


    private static async Task<IResult> GetLoad(
        ISender sender,
        IUser user)
    {
        if (string.IsNullOrEmpty(user.Id))
            return Results.Unauthorized();

        var vm = await sender.Send(new GetAthleteLoadQuery(user.Id));
        return Results.Ok(vm);
    }


    private static async Task<IResult> GetReadiness(
        ISender sender,
        IUser user)
    {
        if (string.IsNullOrEmpty(user.Id))
            return Results.Unauthorized();

        var vm = await sender.Send(new GetAthleteReadinessQuery(user.Id));
        return Results.Ok(vm);
    }


    private static async Task<IResult> GetRecommendations(
        ISender sender,
        IUser user,
        [FromQuery] string goal = "base_fitness")
    {
        if (string.IsNullOrEmpty(user.Id))
            return Results.Unauthorized();

        var vm = await sender.Send(new GetAthleteRecommendationsQuery(user.Id, goal));
        return Results.Ok(vm);
    }


    private static async Task<IResult> TrainSrpeModel(ISender sender, IUser user)
    {
        if (string.IsNullOrEmpty(user.Id))
            return Results.Unauthorized();

        var result = await sender.Send(new TrainSrpeModelCommand());
        if (result is null)
            return Results.BadRequest(new
            {
                error = "Not enough data",
                detail = "At least 5 sessions with athlete-reported RPE are required to train the model. " +
                         "Use POST /api/workout-sessions/{id}/report-rpe after each session."
            });

        return Results.Ok(result);
    }


    private static async Task<IResult> GetSrpeFeatureImportance(
        IMlIntelligenceService mlService,
        IUser user)
    {
        if (string.IsNullOrEmpty(user.Id))
            return Results.Unauthorized();

        var result = await mlService.GetSrpeFeatureImportanceAsync(user.Id);
        return result is null
            ? Results.StatusCode(503)
            : Results.Ok(result);
    }


    private static async Task<IResult> ImportGpx(
        IFormFile file,
        IUser user,
        IGpxImportService gpxImportService,
        IDataAggregatorService aggregator,
        [FromQuery] int workoutType = 9,
        CancellationToken ct = default)
    {
        if (string.IsNullOrEmpty(user.Id))
            return Results.Unauthorized();

        if (file is null || file.Length == 0)
            return Results.BadRequest(new { error = "No file uploaded." });

        var ext = Path.GetExtension(file.FileName).TrimStart('.').ToLowerInvariant();
        if (ext is not ("gpx" or "tcx" or "fit"))
            return Results.BadRequest(new { error = $"Unsupported file type '.{ext}'. Allowed: .gpx, .tcx, .fit" });

        if (file.Length > 50 * 1024 * 1024)
            return Results.BadRequest(new { error = "File size must be under 50 MB." });

        await using var stream = file.OpenReadStream();
        var hint = (WorkoutType)Math.Clamp(workoutType, 0, 9);

        var data = gpxImportService.ParseActivityFile(user.Id, stream, file.FileName, hint);
        if (data is null)
            return Results.UnprocessableEntity(new
            {
                error = "Could not parse the activity file. " +
                        "Make sure it is a valid GPX 1.1, TCX, or Garmin FIT file with track data."
            });

        var sessionId = await aggregator.ProcessParsedActivityAsync(user.Id, data, ct);

        if (sessionId is null)
            return Results.Conflict(new { error = "This activity was already imported (duplicate detected)." });

        return Results.Created($"/api/workout-sessions/{sessionId}", new
        {
            id = sessionId,
            durationMinutes = data.DurationMinutes,
            workoutType = data.WorkoutType.ToString(),
            startTime = data.StartTime,
            distanceMeters = data.DistanceMeters,
            hasHeartRate = data.AverageHeartRate.HasValue,
            hasRoute = data.RouteJson is not null,
        });
    }
}
