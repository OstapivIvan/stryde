using System.Text.Json;
using System.Xml.Linq;
using Stryde.Application.Common.Interfaces;
using Stryde.Application.Common.Models;
using Stryde.Domain.Enums;
using Microsoft.Extensions.Logging;

namespace Stryde.Infrastructure.ExternalServices.GpxImport;

/// <summary>
/// Parses GPX and TCX (Garmin Training Center XML) files uploaded by the user.
/// No external API — works entirely from the file bytes, no rate limits or OAuth.
///
/// Extracts:
///  - Track points (lat/lon/ele/time)
///  - Heart rate (from Garmin extensions or TCX HRbpm elements)
///  - Distance (computed from track points via Haversine if not explicit)
///  - Duration from first/last point timestamps
/// </summary>
public class GpxImportService(ILogger<GpxImportService> logger) : IGpxImportService
{
    private static readonly XNamespace GpxNs = "http://www.topografix.com/GPX/1/1";
    private static readonly XNamespace GarminNs = "http://www.garmin.com/xmlschemas/TrackPointExtension/v1";
    private static readonly XNamespace TcxNs = "http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2";

    public NormalizedTrackerData? ParseGpx(string userId, Stream stream, WorkoutType hint = WorkoutType.Other)
    {
        try
        {
            var doc = XDocument.Load(stream);
            var root = doc.Root;
            if (root is null) return null;

            // Detect format
            if (root.Name.LocalName.Equals("gpx", StringComparison.OrdinalIgnoreCase))
                return ParseGpxDocument(userId, root, hint);

            if (root.Name.LocalName.Equals("TrainingCenterDatabase", StringComparison.OrdinalIgnoreCase))
                return ParseTcxDocument(userId, root, hint);

            logger.LogWarning("GPX import: unrecognised root element '{Name}'", root.Name.LocalName);
            return null;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "GPX/TCX parse failed for user {UserId}", userId);
            return null;
        }
    }

    public NormalizedTrackerData? ParseActivityFile(
        string userId, Stream stream, string fileName, WorkoutType hint = WorkoutType.Other)
    {
        var ext = Path.GetExtension(fileName).TrimStart('.').ToLowerInvariant();

        if (ext == "fit")
        {
            logger.LogInformation("Parsing FIT file '{FileName}' for user {UserId}", fileName, userId);
            var result = FitDecoder.Decode(userId, stream, hint);
            if (result is null)
                logger.LogWarning("FIT decode returned null for '{FileName}' user {UserId}", fileName, userId);
            return result;
        }

        if (ext is "gpx" or "tcx" or "xml")
        {
            logger.LogInformation("Parsing GPX/TCX file '{FileName}' for user {UserId}", fileName, userId);
            return ParseGpx(userId, stream, hint);
        }

        logger.LogWarning("Unsupported activity file extension '.{Ext}' for user {UserId}", ext, userId);
        return null;
    }


    private NormalizedTrackerData? ParseGpxDocument(string userId, XElement root, WorkoutType hint)
    {
        // Collect all track points across all tracks/segments
        var trkpts = root
            .Descendants(GpxNs + "trkpt")
            .ToList();

        if (trkpts.Count == 0)
        {
            logger.LogWarning("GPX import: no track points found");
            return null;
        }

        var points = trkpts
            .Select(p => new TrackPoint(
                Lat: TryDouble(p.Attribute("lat")?.Value),
                Lon: TryDouble(p.Attribute("lon")?.Value),
                Ele: TryDouble(p.Element(GpxNs + "ele")?.Value),
                Time: TryDateTimeOffset(p.Element(GpxNs + "time")?.Value),
                Hr: TryInt(
                    p.Descendants(GarminNs + "hr").FirstOrDefault()?.Value
                    ?? p.Descendants("hr").FirstOrDefault()?.Value)
            ))
            .Where(p => p.Time.HasValue)
            .OrderBy(p => p.Time)
            .ToList();

        return BuildResult(userId, points, hint, "gpx");
    }


    private NormalizedTrackerData? ParseTcxDocument(string userId, XElement root, WorkoutType hint)
    {
        var ns = root.GetDefaultNamespace();

        var trackpoints = root
            .Descendants(ns + "Trackpoint")
            .ToList();

        if (trackpoints.Count == 0)
        {
            logger.LogWarning("TCX import: no track points found");
            return null;
        }

        // Derive workout type from first Activity Sport attribute if hint is Other
        if (hint == WorkoutType.Other)
        {
            var sport = root.Descendants(ns + "Activity")
                .FirstOrDefault()?.Attribute("Sport")?.Value;
            hint = sport?.ToLowerInvariant() switch
            {
                "running" => WorkoutType.Running,
                "biking" => WorkoutType.Cycling,
                "swimming" => WorkoutType.Swimming,
                "other" => WorkoutType.Other,
                _ => WorkoutType.Other,
            };
        }

        var points = trackpoints
            .Select(p => new TrackPoint(
                Lat: TryDouble(p.Descendants(ns + "LatitudeDegrees").FirstOrDefault()?.Value),
                Lon: TryDouble(p.Descendants(ns + "LongitudeDegrees").FirstOrDefault()?.Value),
                Ele: TryDouble(p.Descendants(ns + "AltitudeMeters").FirstOrDefault()?.Value),
                Time: TryDateTimeOffset(p.Element(ns + "Time")?.Value),
                Hr: TryInt(p.Descendants(ns + "Value").FirstOrDefault()?.Value)
            ))
            .Where(p => p.Time.HasValue)
            .OrderBy(p => p.Time)
            .ToList();

        return BuildResult(userId, points, hint, "tcx");
    }


    private NormalizedTrackerData BuildResult(
        string userId, List<TrackPoint> points, WorkoutType hint, string format)
    {
        var startTime = points.First().Time!.Value;
        var endTime = points.Last().Time!.Value;
        var durationMinutes = (int)Math.Max(1, (endTime - startTime).TotalMinutes);

        // Heart rate stats
        var hrPoints = points.Where(p => p.Hr.HasValue).Select(p => p.Hr!.Value).ToList();
        double? avgHr = hrPoints.Count > 0 ? hrPoints.Average() : null;
        double? maxHr = hrPoints.Count > 0 ? (double)hrPoints.Max() : null;
        double? minHr = hrPoints.Count > 0 ? (double)hrPoints.Min() : null;

        // Time above 85% HRmax (approximate using max HR from file)
        double? time85 = null;
        if (hrPoints.Count > 0 && maxHr.HasValue && maxHr > 0)
        {
            var threshold = maxHr.Value * 0.85;
            var aboveCount = hrPoints.Count(hr => hr >= threshold);
            // Each HR sample covers (duration / total_samples) minutes
            var minPerSample = durationMinutes / (double)hrPoints.Count;
            time85 = aboveCount * minPerSample;
        }

        // Distance via Haversine
        double totalDistanceMeters = 0;
        for (int i = 1; i < points.Count; i++)
        {
            if (points[i - 1].Lat.HasValue && points[i - 1].Lon.HasValue &&
                points[i].Lat.HasValue && points[i].Lon.HasValue)
            {
                totalDistanceMeters += Haversine(
                    points[i - 1].Lat!.Value, points[i - 1].Lon!.Value,
                    points[i].Lat!.Value, points[i].Lon!.Value);
            }
        }

        // Elevation gain (positive only)
        double elevationGain = 0;
        for (int i = 1; i < points.Count; i++)
        {
            if (points[i].Ele.HasValue && points[i - 1].Ele.HasValue)
            {
                var delta = points[i].Ele!.Value - points[i - 1].Ele!.Value;
                if (delta > 0) elevationGain += delta;
            }
        }

        // Serialise route as compact JSON array for storage in WorkoutSession.RouteJson.
        // Keys MUST match LatLng interface in the mobile app: { latitude, longitude }.
        var routeJson = JsonSerializer.Serialize(
            points
                .Where(p => p.Lat.HasValue && p.Lon.HasValue)
                .Select(p => new { latitude = Math.Round(p.Lat!.Value, 6), longitude = Math.Round(p.Lon!.Value, 6) })
                .ToArray()
        );

        var rawJson = JsonSerializer.Serialize(new
        {
            format,
            pointCount = points.Count,
            distanceMeters = Math.Round(totalDistanceMeters, 1),
            elevationGainMeters = Math.Round(elevationGain, 1),
        });

        var externalId = $"gpx_{userId}_{startTime:yyyyMMddHHmmss}";

        return new NormalizedTrackerData(
            ExternalActivityId: externalId,
            UserId: userId,
            Source: DataSource.Other,
            WorkoutType: hint,
            StartTime: startTime,
            EndTime: endTime,
            DurationMinutes: durationMinutes,
            AverageHeartRate: avgHr.HasValue ? Math.Round(avgHr.Value, 1) : null,
            PeakHeartRate: maxHr,
            MinHeartRate: minHr,
            TimeAbove85PercentHRmaxMinutes: time85.HasValue ? Math.Round(time85.Value, 1) : null,
            HeartRateZonesJson: null,
            RawDataJson: rawJson,
            RouteJson: routeJson,
            DistanceMeters: totalDistanceMeters > 0 ? Math.Round(totalDistanceMeters, 1) : null
        );
    }


    private static double Haversine(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6_371_000; // metres
        var dLat = ToRad(lat2 - lat1);
        var dLon = ToRad(lon2 - lon1);
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2)
              + Math.Cos(ToRad(lat1)) * Math.Cos(ToRad(lat2))
              * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return R * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }

    private static double ToRad(double deg) => deg * Math.PI / 180.0;
    private static double? TryDouble(string? s) => double.TryParse(s, out var v) ? v : null;
    private static int? TryInt(string? s) => int.TryParse(s, out var v) ? v : null;
    private static DateTimeOffset? TryDateTimeOffset(string? s) =>
        DateTimeOffset.TryParse(s, out var v) ? v : null;

    private record TrackPoint(
        double? Lat, double? Lon, double? Ele,
        DateTimeOffset? Time, int? Hr);
}
