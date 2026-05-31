using Stryde.Application.Workouts.Commands.CreateWorkout;
using Stryde.Application.Workouts.Commands.DeleteWorkout;
using Stryde.Application.Workouts.Commands.UpdateWorkout;
using Stryde.Application.Workouts.Queries.GetWorkoutById;
using Stryde.Application.Workouts.Queries.GetWorkouts;
using Stryde.Domain.Enums;
using Stryde.Web.Infrastructure;
using MediatR;
using Microsoft.AspNetCore.Mvc;

namespace Stryde.Web.Endpoints;

public class Workouts : EndpointGroupBase
{
    public override void Map(RouteGroupBuilder group)
    {
        group.MapGet("/", GetWorkouts).RequireAuthorization();
        group.MapGet("/{id:int}", GetWorkoutById).RequireAuthorization();
        group.MapPost("/", CreateWorkout).RequireAuthorization();
        group.MapPut("/{id:int}", UpdateWorkout).RequireAuthorization();
        group.MapDelete("/{id:int}", DeleteWorkout).RequireAuthorization();
    }

    private static async Task<IResult> GetWorkouts(
        ISender sender,
        [FromQuery] WorkoutType? workoutType,
        [FromQuery] bool? isTemplate,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to)
    {
        var result = await sender.Send(new GetWorkoutsQuery
        {
            WorkoutType = workoutType,
            IsTemplate = isTemplate,
            FromDate = from,
            ToDate = to
        });
        return Results.Ok(result);
    }

    private static async Task<IResult> GetWorkoutById(ISender sender, int id)
    {
        var result = await sender.Send(new GetWorkoutByIdQuery(id));
        return Results.Ok(result);
    }

    private static async Task<IResult> CreateWorkout(ISender sender, CreateWorkoutCommand command)
    {
        var id = await sender.Send(command);
        return Results.Created($"/api/workouts/{id}", new { id });
    }

    private static async Task<IResult> UpdateWorkout(ISender sender, int id, UpdateWorkoutCommand command)
    {
        if (id != command.Id) return Results.BadRequest();
        await sender.Send(command);
        return Results.NoContent();
    }

    private static async Task<IResult> DeleteWorkout(ISender sender, int id)
    {
        await sender.Send(new DeleteWorkoutCommand(id));
        return Results.NoContent();
    }
}
