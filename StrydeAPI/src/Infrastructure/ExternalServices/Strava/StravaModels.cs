namespace Stryde.Infrastructure.ExternalServices.Strava;

internal record StravaTokenResponse(
    string AccessToken,
    string RefreshToken,
    long ExpiresAt,
    StravaAthlete Athlete
);

internal record StravaAthlete(
    long Id,
    string Firstname,
    string Lastname
);

internal record StravaActivity(
    long Id,
    string Name,
    string Type,
    string SportType,
    string StartDateLocal,
    float ElapsedTime,
    float? Distance,
    float? TotalElevationGain,
    float? AverageHeartrate,
    float? MaxHeartrate,
    float? AverageSpeed,
    float? MovingTime,
    int? SufferScore,
    string? Map
);

internal record StravaActivitiesResponse(IReadOnlyList<StravaActivity> Activities);
